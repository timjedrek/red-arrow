/**
 * Red Arrow callable functions.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");
const nodemailer = require("nodemailer");
const admin = require("firebase-admin");
admin.initializeApp();

const SMTP_URI = defineSecret("SMTP_URI");

/**
 * Grants the admin claim (legacy dashboard form). Merges into existing
 * claims so instructor flags are not wiped.
 */
exports.addAdminRoleSecondGen = onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new Error("Unauthorized request: User must be logged in.");
    }

    if (!request.auth.token.admin) {
      throw new Error("Permission denied: Only admins can add other admins.");
    }

    const { email } = request.data;
    const auth = admin.auth();
    const user = await auth.getUserByEmail(email);

    const claims = user.customClaims ?? {};
    await auth.setCustomUserClaims(user.uid, { ...claims, admin: true });

    return { message: `Success! ${email} has been granted admin privileges.` };
  } catch (error) {
    console.error("Error in addAdminRoleSecondGen:", error);
    return { error: error.message || "Failed to add admin role." };
  }
});


/**
 * Sends queued `mail` documents via SMTP (self-managed Trigger Email).
 * Site code writes mail/{id} = { to, message: { subject, text?, html? } }.
 * SMTP connection string lives in the SMTP_URI secret, e.g.
 *   smtp://user%40domain.com:PASSWORD@smtp.office365.com:587
 */
exports.sendQueuedMail = onDocumentCreated(
  { document: "mail/{id}", secrets: [SMTP_URI] },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const mail = snap.data();
    if (!mail?.to || !mail?.message) {
      console.error("sendQueuedMail: doc missing to/message, skipping");
      return;
    }
    try {
      const transport = nodemailer.createTransport(SMTP_URI.value());
      const info = await transport.sendMail({
        from: mail.from,
        to: Array.isArray(mail.to) ? mail.to.join(", ") : mail.to,
        subject: mail.message.subject ?? "(no subject)",
        text: mail.message.text,
        html: mail.message.html,
      });
      await snap.ref.update({
        status: "sent",
        deliveredMessageId: info.messageId,
        deliveredAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log(`sendQueuedMail: sent ${event.params.id} -> ${info.messageId}`);
    } catch (error) {
      console.error(`sendQueuedMail: failed for ${event.params.id}:`, error);
      await snap.ref
        .update({ status: "error", error: String(error.message ?? error) })
        .catch(() => {});
    }
  }
);
