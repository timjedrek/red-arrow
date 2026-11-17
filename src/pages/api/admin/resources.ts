import type { APIRoute } from "astro";
import { app } from "../../../firebase/server";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { verifySession } from "../../../lib/api-auth";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const validUrl = (v: unknown): string | null => {
  const url = String(v ?? "").trim();
  if (!url) return "URL required";
  if (url.length > 500) return "URL too long";
  /* The dashboard renders this as an href — only real web links allowed */
  if (!/^https?:\/\//i.test(url)) return "URL must start with http:// or https://";
  return null;
};

const validTitle = (v: unknown): string | null => {
  const title = String(v ?? "").trim();
  if (!title) return "Title required";
  if (title.length > 120) return "Title too long (max 120)";
  return null;
};

export const POST: APIRoute = async ({ request }) => {
  const claims = await verifySession(request);
  if (!claims) return new Response("Unauthorized", { status: 401 });
  if (claims.admin !== true) return new Response("Forbidden", { status: 403 });

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    id?: string;
    title?: string;
    url?: string;
  } | null;

  const db = getFirestore(app);
  try {
    if (body?.action === "add") {
      const err = validTitle(body.title) ?? validUrl(body.url);
      if (err) return json({ error: err }, 400);
      const ref = await db.collection("resources").add({
        title: String(body.title).trim(),
        url: String(body.url).trim(),
        createdAt: Timestamp.now(),
        createdBy: (claims.name as string) ?? (claims.email as string) ?? claims.uid,
      });
      return json({ ok: true, id: ref.id });
    }
    if (body?.action === "delete") {
      if (!body.id) return json({ error: "id required" }, 400);
      await db.doc(`resources/${body.id}`).delete();
      return json({ ok: true });
    }
    return json({ error: "Invalid action" }, 400);
  } catch (error) {
    console.error("admin resources failed:", error);
    return json({ error: "Something went wrong" }, 500);
  }
};
