import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ redirect, cookies }) => {
  cookies.delete("__session", {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
  });
  return redirect("/signin");
};
