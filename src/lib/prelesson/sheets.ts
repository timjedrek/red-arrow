import { app } from "../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import type { CollectionReference, Firestore } from "firebase-admin/firestore";
import type { InstructorOption, Sheet } from "./types";

const db: Firestore = getFirestore(app);
const sheetsCol = db.collection("prelesson_sheets") as CollectionReference;

const iso = (v: unknown): string => {
  const t = v as { toDate?: () => Date } | undefined;
  return t?.toDate ? t.toDate().toISOString() : (v as string) ?? null;
};

/* Firestore Timestamps are not JSON-serializable — flatten to ISO strings. */
export const serializeSheet = (id: string, s: FirebaseFirestore.DocumentData): Record<string, unknown> => ({
  id,
  uid: s.uid,
  studentName: s.studentName,
  studentEmail: s.studentEmail,
  flightDate: s.flightDate,
  tail: s.tail,
  instructorUid: s.instructorUid,
  instructorName: s.instructorName,
  submittedAt: iso(s.submittedAt),
  summary: s.summary ?? {},
  reviewed: s.reviewed ?? false,
  review: s.review
    ? { notes: s.review.notes, byName: s.review.byName, at: iso(s.review.at) }
    : null,
  soloStatus: s.soloStatus ?? null,
  solo: s.solo
    ? { cert: s.solo.cert, certExp: s.solo.certExp, signedAt: iso(s.solo.signedAt), signedByName: s.solo.signedByName }
    : null,
});

export type SheetFilter = "all" | "open" | "solo" | "done";

export const listSheets = async (filter: SheetFilter): Promise<Record<string, unknown>[]> => {
  let q = sheetsCol.orderBy("submittedAt", "desc").limit(200) as FirebaseFirestore.Query;
  if (filter === "open") q = q.where("reviewed", "==", false);
  if (filter === "done") q = q.where("reviewed", "==", true);
  if (filter === "solo") q = q.where("soloStatus", "==", "requested");
  const snap = await q.get();
  return snap.docs.map((d) => serializeSheet(d.id, d.data()));
};

export const getSheet = async (id: string) => {
  const doc = await sheetsCol.doc(id).get();
  return doc.exists ? { id: doc.id, data: doc.data()! } : null;
};

export const createSheet = async (fields: {
  uid: string;
  studentName: string;
  studentEmail: string;
  flightDate: string;
  tail: string;
  instructorUid: string;
  instructorName: string;
  summary: Record<string, unknown>;
  data: Record<string, unknown>;
  report?: string;
  soloStatus?: "requested" | null;
  ip: string;
  ipHash: string;
}) => {
  const ref = await sheetsCol.add({
    uid: fields.uid,
    studentName: fields.studentName,
    studentEmail: fields.studentEmail,
    flightDate: fields.flightDate,
    tail: fields.tail,
    instructorUid: fields.instructorUid,
    instructorName: fields.instructorName,
    summary: fields.summary,
    data: fields.data,
    report: fields.report ?? "",
    submittedAt: Timestamp.now(),
    reviewed: false,
    review: null,
    reviewBy: null,
    reviewAt: null,
    soloStatus: fields.soloStatus ?? null,
    solo: null,
    notifiedAt: null,
  });
  return ref.id;
};

export const mineSheets = async (uid: string) => {
  const snap = await sheetsCol
    .where("uid", "==", uid)
    .orderBy("submittedAt", "desc")
    .limit(100)
    .get();
  return snap.docs.map((d) => serializeSheet(d.id, d.data()));
};

export const reviewSheet = async (id: string, byUid: string, byName: string, notes: string) => {
  await sheetsCol.doc(id).update({
    reviewed: true,
    review: { notes, byUid, byName, at: Timestamp.now() },
  });
};

/* Re-sign guard: transaction so two tabs can't both flip a sheet out of
   'requested'. */
export const soloSign = async (
  id: string,
  byUid: string,
  byName: string,
  cert: string,
  certExp: string,
) => {
  await db.runTransaction(async (tx) => {
    const ref = sheetsCol.doc(id);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("Sheet not found");
    if (snap.data()!["soloStatus"] !== "requested") {
      throw new Error("This solo request is no longer pending");
    }
    tx.update(ref, {
      soloStatus: "authorized",
      solo: { cert, certExp, attest: true, signedAt: Timestamp.now(), signedBy: byUid, signedByName: byName },
    });
  });
};

export const deleteSheet = async (id: string, byUid: string, byName: string) => {
  await sheetsCol.doc(id).delete();
  await audit("delete", id, byUid, byName, "Sheet deleted by admin");
};

export const audit = async (
  action: string,
  sheetId: string,
  byUid: string,
  byName: string,
  detail: string,
) => {
  await db.collection("prelesson_audit").add({
    action,
    sheetId,
    byUid,
    byName,
    at: Timestamp.now(),
    detail,
  });
};

/* Prefill for the solo-sign form: scan the instructor's recent sheets for the
   last solo they signed. honey: 25-doc scan instead of a composite index —
   fine at flight-school volume. */
export const lastSoloFor = async (uid: string) => {
  const snap = await sheetsCol.orderBy("submittedAt", "desc").limit(25).get();
  for (const d of snap.docs) {
    const solo = d.data()["solo"] as { signedBy?: string; cert?: string; certExp?: string } | null;
    if (solo && solo.signedBy === uid) {
      return { cert: solo.cert ?? "", certExp: solo.certExp ?? "" };
    }
  }
  return null;
};

export const getFleet = async () => {
  const snap = await db.collection("prelesson_fleet").orderBy("tail").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const saveFleet = async (
  entry: { tail: string; bewW: number; bewArm: number; maxW: number; utilW: number; insp?: Record<string, unknown> },
  byUid: string,
  byName: string,
) => {
  await db.doc(`prelesson_fleet/${entry.tail}`).set({
    ...entry,
    insp: entry.insp ?? {},
    byUid,
    byName,
    updatedAt: Timestamp.now(),
  });
};

/* 20 submissions per uid per hour (plan §5). honey: IP bucket is in-memory
   per function instance — acceptable secondary gate; revisit if abuse appears. */
export const checkRate = async (uid: string): Promise<boolean> => {
  const ref = db.doc(`prelesson_rate/${uid}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    if (!snap.exists) {
      tx.set(ref, { windowStart: Timestamp.fromMillis(now), count: 1 });
      return true;
    }
    const data = snap.data()!;
    const ws = (data["windowStart"] as Timestamp | undefined)?.toMillis?.() ?? 0;
    if (now - ws > 3_600_000) {
      tx.set(ref, { windowStart: Timestamp.fromMillis(now), count: 1 });
      return true;
    }
    if ((data["count"] as number) >= 20) return false;
    tx.update(ref, { count: (data["count"] as number) + 1 });
    return true;
  });
};

/* Instructor picker — claims aren't queryable, so enumerate Auth users. */
export const instructors = async (): Promise<InstructorOption[]> => {
  const out: InstructorOption[] = [];
  let pageToken: string | undefined;
  do {
    const res = await getAuth(app).listUsers(100, pageToken);
    for (const u of res.users) {
      if (u.customClaims?.instructor === true) {
        out.push({ uid: u.uid, email: u.email ?? "", name: u.displayName ?? u.email ?? "" });
      }
    }
    pageToken = res.pageToken;
  } while (pageToken);
  return out.sort((a, b) => a.name.localeCompare(b.name));
};
