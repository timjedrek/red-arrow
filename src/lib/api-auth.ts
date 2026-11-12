import { app } from "../firebase/server";
import { getAuth } from "firebase-admin/auth";

/**
 * Verify the `__session` cookie from an incoming request.
 * Returns the decoded token (with custom claims) or null.
 * `admin` implies `instructor` at call sites.
 */
export const verifySession = async (request: Request) => {
  /* Must be named __session: Firebase Hosting strips every other cookie
     before forwarding the request to the SSR backend. */
  const session = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__session=([^;]+)/)?.[1];
  if (!session) return null;
  try {
    /* No checkRevoked: any claim update bumps tokensValidAfterTime, which
       would invalidate every existing session for that user. The site has
       no session-revoke flow, so skipping it is correct here. */
    return await getAuth(app).verifySessionCookie(session);
  } catch (error) {
    console.error("verifySession failed:", error);
    return null;
  }
};
