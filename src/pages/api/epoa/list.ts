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
    const sessions = snap.docs.map((d) => {
      const s = d.data();
      return {
        id: d.id,
        poa: s["poa"] ?? null,
        poaCode: s["poaCode"] ?? null,
        applicant: s["applicant"] ?? null,
        date: s["date"] ?? null,
        aircraft: s["aircraft"] ?? null,
        status: s["status"] ?? "draft",
        outcome: s["outcome"] ?? null,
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
