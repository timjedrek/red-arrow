import type { APIRoute } from "astro";
import { app } from "../../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { verifySession } from "../../../lib/api-auth";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const POST: APIRoute = async ({ request }) => {
  const claims = await verifySession(request);
  if (!claims) return new Response("Unauthorized", { status: 401 });
  if (claims.admin !== true) return new Response("Forbidden", { status: 403 });

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    email?: string;
    instructor?: boolean;
  } | null;
  if (!body?.email || !["make-admin", "set-instructor"].includes(body.action ?? "")) {
    return json({ error: "action (make-admin|set-instructor) and email required" }, 400);
  }

  const auth = getAuth(app);
  let target;
  try {
    target = await auth.getUserByEmail(body.email);
  } catch {
    return json({ error: "User not found" }, 404);
  }

  const current = target.customClaims ?? {};

  if (body.action === "make-admin") {
    await auth.setCustomUserClaims(target.uid, { ...current, admin: true });
    return json({ ok: true, email: body.email, admin: true });
  }

  /* set-instructor: admin accounts are off-limits to avoid locking out role managers */
  if (current.admin) {
    return json({ error: "Cannot change an admin via this tool" }, 403);
  }
  const next = { ...current };
  if (body.instructor) next.instructor = true;
  else delete next.instructor;
  await auth.setCustomUserClaims(target.uid, next);
  return json({ ok: true, email: body.email, instructor: !!body.instructor });
};
