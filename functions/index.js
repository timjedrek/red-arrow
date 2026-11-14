/**
 * Red Arrow callable functions.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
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
