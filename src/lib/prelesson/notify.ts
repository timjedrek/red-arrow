import { app } from "../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const FROM = "Red Arrow Flight Academy <no-reply@flyredarrow.com>";
const FROM_USER = "no-reply@flyredarrow.com";

interface GraphConfig {
  tenant: string;
  client: string;
  secret: string;
}

/**
 * Notification slice: on sheet submit, record a `mail` document (audit
 * trail) and send it via the Graph API Mail.Send application flow — the
 * M365 tenant's Security Defaults block basic SMTP auth (535 5.7.139).
 * App credentials live in the server-only `config/mail` doc (clients are
 * denied by firestore.rules; Admin SDK bypasses them). Mail must never
 * break the submit path.
 */
export const notifyInstructor = async (fields: {
  instructorUid: string;
  studentName: string;
  flightDate: string;
  tail: string;
  sheetId: string;
  solo?: boolean;
  report?: string;
}, origin: string): Promise<boolean> => {
  try {
    const user = await getAuth(app).getUser(fields.instructorUid);
    const to = user.email;
    if (!to) return false;
    const subject = `Pre-lesson sheet: ${fields.studentName} · ${fields.tail} · ${fields.flightDate}`;
    const html = `
      <p><b>${fields.studentName}</b> submitted a pre-lesson sheet for <b>${fields.tail}</b>, flight date <b>${fields.flightDate}</b>.${fields.solo ? " <b>SOLO authorization requested.</b>" : ""}</p>
      ${fields.report ? `<pre style="font:12px/1.5 monospace;white-space:pre-wrap;background:#f4f2ed;padding:12px;border-radius:8px">${fields.report.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string))}</pre>` : ""}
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
      const g = snap.data()?.graph as GraphConfig | undefined;
      if (!g) throw new Error("config/mail has no graph credentials");
      const tokenRes = await fetch(
        `https://login.microsoftonline.com/${g.tenant}/oauth2/v2.0/token`,
        {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "client_credentials",
            client_id: g.client,
            client_secret: g.secret,
            scope: "https://graph.microsoft.com/.default",
          }),
        },
      );
      if (!tokenRes.ok)
        throw new Error(`Graph token: ${tokenRes.status} ${await tokenRes.text()}`);
      const { access_token } = (await tokenRes.json()) as { access_token: string };
      const sendRes = await fetch(
        `https://graph.microsoft.com/v1.0/users/${FROM_USER}/sendMail`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${access_token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            message: {
              subject,
              body: { contentType: "HTML", content: html },
              from: {
                emailAddress: { address: FROM_USER, name: "Red Arrow Flight Academy" },
              },
              toRecipients: [{ emailAddress: { address: to } }],
            },
            saveToSentItems: false,
          }),
        },
      );
      if (!sendRes.ok)
        throw new Error(`Graph sendMail: ${sendRes.status} ${await sendRes.text()}`);
      await doc.update({
        status: "sent",
        deliveredMessageId: `graph:${sendRes.status}`,
        deliveredAt: Timestamp.now(),
      });
    } catch (error) {
      console.error("notifyInstructor Graph send failed:", error);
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
