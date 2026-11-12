import type { APIRoute } from "astro";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { app } from "../../../firebase/server";

export const POST: APIRoute = async ({ request, redirect }) => {
  const auth = getAuth(app);

  /* Get form data */
  const formData = await request.formData();
  const email = formData.get("email")?.toString();
  const password = formData.get("password")?.toString();
  const name = formData.get("name")?.toString();

  if (!email || !password || !name) {
    return new Response(`Missing form data ${email}, ${password}, ${name}`, {
      status: 400,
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
  } catch (error: any) {
    return new Response(error?.code === "auth/email-already-exists"
      ? "An account with this email already exists"
      : "Something went wrong", { status: 400 });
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
