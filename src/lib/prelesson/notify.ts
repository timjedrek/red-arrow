import { app } from "../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import nodemailer from "nodemailer";

const FROM = "Red Arrow Flight Academy <no-reply@flyredarrow.com>";

/**
 * Notification slice: on sheet submit, record a `mail` document (audit
 * trail) and send it directly via nodemailer. The SMTP connection string
 * lives in the server-only `config/mail` doc (clients are denied by
 * firestore.rules; Admin SDK bypasses them). Mail must never break the
 * submit path.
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
    const doc = await getFirestore(app).collection("mail").add({
      from: FROM,
      to,
      message: { subject, html },
      sheetId: fields.sheetId,
      createdAt: Timestamp.now(),
    });
    try {
      const snap = await getFirestore(app).doc("config/mail").get();
      const uri = snap.data()?.smtpUri as string | undefined;
      if (!uri) throw new Error("config/mail has no smtpUri");
      const info = await nodemailer.createTransport(uri).sendMail({
        from: FROM,
        to,
        subject,
        html,
      });
      await doc.update({
        status: "sent",
        deliveredMessageId: info.messageId,
        deliveredAt: Timestamp.now(),
      });
    } catch (error) {
      console.error("notifyInstructor SMTP send failed:", error);
      await doc
        .update({ status: "error", error: String((error as Error).message ?? error) })
        .catch(() => {});
      return false;
    }
    return true;
  } catch (error) {
    /* Mail must never break the submit path */
    console.error("notifyInstructor failed:", error);
    return false;
  }
};
