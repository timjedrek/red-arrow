import { app } from "../../firebase/server";
import { getFirestore } from "firebase-admin/firestore";

const iso = (v: unknown): string | null => {
  const t = v as { toDate?: () => Date } | undefined;
  return t?.toDate ? t.toDate().toISOString() : null;
};

/**
 * Latest 100 sessions (full documents — the recorder's refreshList merges
 * them by id with the localStorage copy, so summaries are not enough).
 */
export const listSessions = async (
  uid: string,
  isAdmin: boolean,
): Promise<Record<string, unknown>[]> => {
  let q = getFirestore(app)
    .collection("sessions")
    .orderBy("updatedAt", "desc")
    .limit(100) as FirebaseFirestore.Query;
  if (!isAdmin) q = q.where("instructorId", "==", uid);
  const snap = await q.get();
  return snap.docs.map((d) => {
    const s = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      ...s,
      createdAt: iso(s["createdAt"]),
      updatedAt: iso(s["updatedAt"]),
      pdfUploadedAt: iso(s["pdfUploadedAt"]),
    };
  });
};
