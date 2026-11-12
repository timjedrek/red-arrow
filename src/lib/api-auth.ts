import { app } from "../firebase/server";
import { getAuth } from "firebase-admin/auth";

/**
 * Verify the `session` cookie from an incoming request.
 * Returns the decoded token (with custom claims) or null.
 * `admin` implies `instructor` at call sites.
 */
export const verifySession = async (request: Request) => {
  const session = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)session=([^;]+)/)?.[1];
  if (!session) return null;
  try {
    return await getAuth(app).verifySessionCookie(session, true);
  } catch {
    return null;
  }
};
