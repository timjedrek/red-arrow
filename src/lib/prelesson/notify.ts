import { app } from "../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

/**
 * Notification slice: on sheet submit, drop a `mail` document that the
 * Trigger Email extension (firestore-send-email) sends via the configured
 * SMTP relay. Until the extension is installed these docs simply queue up
 * harmlessly. Delivery status is written back by the extension.
 */
export const notifyInstructor = async (fields: {
  instructorUid: string;
  studentName: string;
  flightDate: string;
  tail: string;
  sheetId: string;
}, origin: string): Promise<boolean> => {
  try {
    const user = await getAuth(app).getUser(fields.instructorUid);
    const to = user.email;
    if (!to) return false;
    const subject = `Pre-lesson sheet: ${fields.studentName} · ${fields.tail} · ${fields.flightDate}`;
    const html = `
      <p><b>${fields.studentName}</b> submitted a pre-lesson sheet for <b>${fields.tail}</b>, flight date <b>${fields.flightDate}</b>.</p>
      <p><a href="${origin}/instructor/prelesson">Open the pre-lesson console to review it</a></p>`;
    await getFirestore(app).collection("mail").add({
      to,
      message: { subject, html },
      sheetId: fields.sheetId,
      createdAt: Timestamp.now(),
    });
    return true;
  } catch (error) {
    /* Mail must never break the submit path */
    console.error("notifyInstructor failed:", error);
    return false;
  }
};
