import type { APIRoute } from "astro";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { app } from "../../../firebase/server";
import { checkRateLimit } from "../../../lib/rate-limit";

export const POST: APIRoute = async ({ request, redirect }) => {
  const auth = getAuth(app);

  /* Get form data. Never echo submitted values (password included)
     back in errors, and never distinguish "email already exists"
     from success — both are account-enumeration oracles. */
  const formData = await request.formData();
  const email = formData.get("email")?.toString();
  const password = formData.get("password")?.toString();
  const name = formData.get("name")?.toString();

  if (!email || !password || !name) {
    return new Response("Missing email, password, or name", { status: 400 });
  }
  if (password.length < 8) {
    return new Response("Password must be at least 8 characters", {
      status: 400,
    });
  }

  /* Throttle account creation per IP (10/hr), same fixed-window
     pattern as prelesson submit. */
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!(await checkRateLimit(`register:${ip}`))) {
    return new Response("Too many attempts — try again later", {
      status: 429,
    });
  }

  /* Create user */
  let record;
  try {
    record = await auth.createUser({
      email,
      password,
      displayName: name,
    });
  } catch {
    return new Response("Something went wrong", { status: 400 });
  }

  /* User doc is written server-side (clients can no longer write users) */
  const db = getFirestore(app);
  await db.doc(`users/${record.uid}`).set({
    email,
    name,
    uid: record.uid,
    student: false,
    pending: true,
  });

  return redirect("/signin");
};
