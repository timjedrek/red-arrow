import type { APIRoute } from "astro";
import { verifySession } from "../../../lib/api-auth";
import { listSessions } from "../../../lib/epoa/list";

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
    const sessions = await listSessions(claims.uid, isAdmin);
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
