import type { APIRoute } from "astro";
import { app } from "../../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { verifySession } from "../../../lib/api-auth";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/* Approval-state transitions: action → { student, pending } */
const ACTIONS: Record<string, { student: boolean; pending: boolean }> = {
  approve: { student: true, pending: false },
  reject: { student: false, pending: false },
  requeue: { student: false, pending: true },
};

export const GET: APIRoute = async ({ request, url }) => {
  const claims = await verifySession(request);
  if (!claims) return new Response("Unauthorized", { status: 401 });
  if (claims.admin !== true) return new Response("Forbidden", { status: 403 });

  const filter = url.searchParams.get("filter") ?? "all";
  const db = getFirestore(app);
  let snap;
  if (filter === "students") {
    snap = await db
      .collection("users")
      .where("student", "==", true)
      .orderBy("name")
      .get();
  } else if (filter === "pending") {
    snap = await db
      .collection("users")
      .where("pending", "==", true)
      .orderBy("name")
      .get();
  } else if (filter === "rejected") {
    snap = await db
      .collection("users")
      .where("student", "==", false)
      .where("pending", "==", false)
      .orderBy("name")
      .get();
  } else {
    snap = await db.collection("users").orderBy("name").get();
  }

  const users = snap.docs.map((doc) => ({ uid: doc.id, ...doc.data() }));
  return json(users);
};

export const POST: APIRoute = async ({ request }) => {
  const claims = await verifySession(request);
  if (!claims) return new Response("Unauthorized", { status: 401 });
  if (claims.admin !== true) return new Response("Forbidden", { status: 403 });

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    uid?: string;
    email?: string;
  } | null;
  if (!body?.action || !(body.action in ACTIONS)) {
    return json({ error: "Invalid action" }, 400);
  }

  const db = getFirestore(app);
  let target = body.uid;
  if (!target && body.email) {
    try {
      target = (await getAuth(app).getUserByEmail(body.email)).uid;
    } catch {
      return json({ error: "User not found" }, 404);
    }
  }
  if (!target) return json({ error: "uid or email required" }, 400);

  await db.doc(`users/${target}`).set(ACTIONS[body.action], { merge: true });
  return json({ ok: true, uid: target });
};
