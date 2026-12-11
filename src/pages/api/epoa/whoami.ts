import type { APIRoute } from "astro";
import { verifySession } from "../../../lib/api-auth";

export const GET: APIRoute = async ({ request }) => {
  const claims = await verifySession(request);
  if (!claims) {
    return new Response(JSON.stringify({ error: "Sign in required" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const isInstructor = claims.instructor === true || claims.admin === true;
  if (!isInstructor) {
    return new Response(JSON.stringify({ error: "Instructors only" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response(
    JSON.stringify({
      uid: claims.uid,
      name: claims.name ?? claims.email ?? claims.uid,
      email: claims.email ?? "",
      role: claims.admin === true ? "admin" : "instructor",
    }),
    { headers: { "Content-Type": "application/json" } },
  );
};
