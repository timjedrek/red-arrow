import type { APIRoute } from "astro";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { app } from "../../../firebase/server";
import { verifySession } from "../../../lib/api-auth";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const POST: APIRoute = async ({ request }) => {
  const claims = await verifySession(request);
  if (!claims) return json({ error: "Sign in required" }, 401);
  const isAdmin = claims.admin === true;
  if (!(claims.instructor === true || isAdmin)) return json({ error: "Instructors only" }, 403);

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (JSON.stringify(body["data"] ?? {}).length > 400_000) return json({ error: "Session too large" }, 413);

  const db = getFirestore(app);
  const now = Timestamp.now();
  const uid = claims.uid;
  const data = (body["data"] ?? {}) as Record<string, unknown>;

  const id = (body["id"] as string) || null;
  try {
    if (id) {
      const ref = db.doc(`sessions/${id}`);
      const snap = await ref.get();
      if (!snap.exists) return json({ error: "Session not found" }, 404);
      const existing = snap.data()!;
      /* Ownership: instructors may only save their own sessions. */
      if (existing["instructorId"] !== uid && !isAdmin) {
        return json({ error: "Not your session" }, 403);
      }
      /* Finalized sessions are locked. */
      if (existing["status"] === "final" && !isAdmin) {
        return json({ error: "Session is finalized" }, 409);
      }
      await ref.update({ ...data, updatedAt: now });
      return json({ ok: true, id });
    }
    /* New session: instructorId is always the caller. */
    const ref = await db.collection("sessions").add({
      ...data,
      instructorId: uid,
      instructor: data["instructor"] ?? claims.name ?? claims.email ?? uid,
      status: data["status"] ?? "draft",
      createdAt: now,
      updatedAt: now,
    });
    return json({ ok: true, id: ref.id });
  } catch (error) {
    console.error("epoa session failed:", error);
    return json({ error: "Something went wrong" }, 500);
  }
};
