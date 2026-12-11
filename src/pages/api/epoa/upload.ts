import type { APIRoute } from "astro";
import { getStorage } from "firebase-admin/storage";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { app } from "../../../firebase/server";
import { verifySession } from "../../../lib/api-auth";

/* Segments: ~5 min @ 24 kbps ≈ 900 KB — cap at 5 MB for headroom. */
const MAX = { seg: 5 * 1024 * 1024, poa: 10 * 1024 * 1024 };
const MIME_OK = new Set(["audio/webm", "audio/mp4", "application/pdf"]);
const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "mp4",
  "application/pdf": "pdf",
};

export const POST: APIRoute = async ({ request }) => {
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

  const sessionId = request.headers.get("x-session-id") ?? "";
  const kind = request.headers.get("x-kind") ?? "";
  const seq = request.headers.get("x-seq") ?? "";
  const mime = (request.headers.get("content-type") ?? "").split(";")[0];

  if (!/^[A-Za-z0-9_-]{10,64}$/.test(sessionId)) {
    return new Response(JSON.stringify({ error: "Invalid session id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (kind !== "seg" && kind !== "poa") {
    return new Response(JSON.stringify({ error: "Invalid kind" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (kind === "seg" && !/^\d{1,4}$/.test(seq)) {
    return new Response(JSON.stringify({ error: "Invalid sequence" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!MIME_OK.has(mime)) {
    return new Response(JSON.stringify({ error: `Type not allowed: ${mime}` }), {
      status: 415,
      headers: { "Content-Type": "application/json" },
    });
  }

  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.byteLength === 0) {
    return new Response(JSON.stringify({ error: "Empty upload" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (buf.byteLength > MAX[kind as keyof typeof MAX]) {
    return new Response(JSON.stringify({ error: "File too large" }), {
      status: 413,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const db = getFirestore(app);
    const ref = db.doc(`sessions/${sessionId}`);
    const snap = await ref.get();
    if (!snap.exists) {
      /* Ownership check via the Firestore session doc. Legacy storeSeg uploads the
         first segment BEFORE any save persists the session doc — auto-provision a
         minimal draft under the caller's uid instead of 404ing. */
      await ref.set(
        {
          instructorId: claims.uid,
          status: "draft",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    } else if (snap.data()!["instructorId"] !== claims.uid && !isAdmin) {
      return new Response(JSON.stringify({ error: "Not your session" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const name =
      kind === "poa" ? `poa.pdf` : `seg-${seq}.${EXT[mime] ?? "bin"}`;
    const path = `epoa/${sessionId}/${name}`;
    await getStorage(app)
      .bucket()
      .file(path)
      .save(buf, { contentType: mime, resumable: false });

    /* Stamp the session doc: the client's save() is refused once a session is
       final, so a retried segment (or the finalize PDF) would otherwise sit in
       Storage while the archive hides it. */
    if (kind === "poa") {
      await ref.update({ pdfUploadedAt: FieldValue.serverTimestamp() });
    } else {
      await db.runTransaction(async (tx) => {
        const doc = await tx.get(ref);
        const audio: Record<string, unknown>[] =
          (doc.data()?.["audio"] as Record<string, unknown>[] | undefined) ?? [];
        const row = audio.find((a) => a["seq"] === Number(seq));
        if (row) {
          row.uploaded = true;
          row.ext = EXT[mime];
          delete row.failed;
        } else {
          audio.push({ seq: Number(seq), uploaded: true, ext: EXT[mime] });
        }
        tx.update(ref, { audio });
      });
    }

    return new Response(JSON.stringify({ ok: true, path }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("epoa upload failed:", error);
    return new Response(
      JSON.stringify({ error: "Upload failed" }),
      {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
