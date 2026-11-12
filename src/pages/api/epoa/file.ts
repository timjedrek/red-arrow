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

    const file = getStorage(app).bucket().file(`epoa/${sessionId}/${name}`);
    const [exists] = await file.exists();
    if (!exists) {
      return new Response(JSON.stringify({ error: "File not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    /* Stream the bytes through this route instead of 302-ing to a signed
       URL: getSignedUrl needs iam.serviceAccounts.signBlob, which the Cloud
       Run runtime SA can't be granted from here. Files are ≤10 MB, so
       buffering is fine. */
    const [buf] = await file.download();
    const contentType = name.endsWith(".pdf")
      ? "application/pdf"
      : name.endsWith(".webm")
        ? "audio/webm"
        : "audio/mp4";
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${name.endsWith(".pdf") ? "attachment" : "inline"}; filename="${name}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error("epoa file failed:", error);
    return new Response(JSON.stringify({ error: "Something went wrong" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
