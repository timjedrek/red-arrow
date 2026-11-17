import { app } from "../../firebase/server";
import { getFirestore } from "firebase-admin/firestore";

export type UserFilter = "students" | "pending" | "rejected" | "all";

export const listUsers = async (filter: UserFilter) => {
  const db = getFirestore(app);
  let snap;
  if (filter === "students") {
    snap = await db
      .collection("users")
      .where("student", "==", true)
      .orderBy("name")
      .get();
  } else if (filter === "pending") {
    snap = await db
      .collection("users")
      .where("pending", "==", true)
      .orderBy("name")
      .get();
  } else if (filter === "rejected") {
    snap = await db
      .collection("users")
      .where("student", "==", false)
      .where("pending", "==", false)
      .orderBy("name")
      .get();
  } else {
    snap = await db.collection("users").orderBy("name").get();
  }
  return snap.docs.map((doc) => ({ uid: doc.id, ...doc.data() }));
};
