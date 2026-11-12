import type { APIRoute } from "astro";
import { getStorage } from "firebase-admin/storage";
import { getFirestore } from "firebase-admin/firestore";
import { app } from "../../../firebase/server";
import { verifySession } from "../../../lib/api-auth";

const NAME_RE = /^[A-Za-z0-9._-]+$/;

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

  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId") ?? "";
  const name = url.searchParams.get("name") ?? "";

  if (!/^[A-Za-z0-9_-]{10,64}$/.test(sessionId) || !NAME_RE.test(name)) {
    return new Response(JSON.stringify({ error: "Invalid file request" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const db = getFirestore(app);
    const snap = await db.doc(`sessions/${sessionId}`).get();
    if (!snap.exists) {
      return new Response(JSON.stringify({ error: "Session not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (snap.data()!["instructorId"] !== claims.uid && !isAdmin) {
      return new Response(JSON.stringify({ error: "Not your session" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const file = getStorage().bucket().file(`epoa/${sessionId}/${name}`);
    const [exists] = await file.exists();
    if (!exists) {
      return new Response(JSON.stringify({ error: "File not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    /* Signed URL valid ~1 h, regenerated on every view. */
    const [signedUrl] = await file.getSignedUrl({
      action: "read",
      expires: Date.now() + 60 * 60 * 1000,
    });
    return new Response(null, { status: 302, headers: { Location: signedUrl } });
  } catch (error) {
    console.error("epoa file failed:", error);
    return new Response(JSON.stringify({ error: "Something went wrong" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
