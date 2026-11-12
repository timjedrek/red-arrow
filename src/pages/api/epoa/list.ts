import type { APIRoute } from "astro";
import { getFirestore } from "firebase-admin/firestore";
import { app } from "../../../firebase/server";
import { verifySession } from "../../../lib/api-auth";

const iso = (v: unknown): string | null => {
  const t = v as { toDate?: () => Date } | undefined;
  return t?.toDate ? t.toDate().toISOString() : null;
};

export const GET: APIRoute = async ({ request }) => {
  const claims = await verifySession(request);
  if (!claims) {
    return new Response(JSON.stringify({ error: "Sign in required" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const isAdmin = claims.admin === true;
  if (!(claims.instructor === true || isAdmin)) {
    return new Response(JSON.stringify({ error: "Instructors only" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const db = getFirestore(app);
    let q = db
      .collection("sessions")
      .orderBy("updatedAt", "desc")
      .limit(100) as FirebaseFirestore.Query;
    if (!isAdmin) q = q.where("instructorId", "==", claims.uid);
    const snap = await q.get();
    /* Full session objects — the legacy refreshList merges remote by id with
       the localStorage copy and expects complete documents, not summaries. */
    const sessions = snap.docs.map((d) => {
      const s = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ...s,
        createdAt: iso(s["createdAt"]),
        updatedAt: iso(s["updatedAt"]),
      };
    });
    return new Response(JSON.stringify({ sessions }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("epoa list failed:", error);
    return new Response(JSON.stringify({ error: "Something went wrong" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
