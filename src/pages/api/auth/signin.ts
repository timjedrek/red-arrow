import type { APIRoute } from "astro";
import { app } from "../../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  const auth = getAuth(app);

  /* Get token from request headers */
  const idToken = request.headers.get("Authorization")?.split("Bearer ")[1];
  if (!idToken) {
    return new Response("No token found", { status: 401 });
  }

  /* Verify id token */
  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken);
  } catch (error) {
    return new Response("Invalid token", { status: 401 });
  }

  /* Upsert users/{uid}: server-side replacement for the old client
     createFirebaseUser. Create-if-missing keeps the original defaults;
     every sign-in refreshes profile fields + lastSignInAt. */
  const db = getFirestore(app);
  const userRef = db.doc(`users/${decoded.uid}`);
  const profile = {
    email: decoded.email ?? null,
    name: decoded.name ?? null,
    uid: decoded.uid,
    lastSignInAt: FieldValue.serverTimestamp(),
  };
  const snap = await userRef.get();
  if (snap.exists) {
    await userRef.set(profile, { merge: true });
  } else {
    await userRef.set({ ...profile, student: false, pending: true });
  }

  /* Create and set session cookie */
  const fiveDays = 60 * 60 * 24 * 5 * 1000;
  const sessionCookie = await auth.createSessionCookie(idToken, {
    expiresIn: fiveDays,
  });

  cookies.set("__session", sessionCookie, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: true,
  });

  return redirect("/dashboard");
};
