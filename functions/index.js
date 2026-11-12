/**
 * Red Arrow callable functions.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
admin.initializeApp();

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
 * Site-wide role-grant tool: sets/clears the `instructor` claim.
 * Admin-only; refuses to modify accounts carrying the admin claim.
 */
exports.setInstructorRole = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in first.");
  }
  if (request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Admins only.");
  }
  const { email, instructor } = request.data ?? {};
  if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new HttpsError("invalid-argument", "email required");
  }
  if (typeof instructor !== "boolean") {
    throw new HttpsError("invalid-argument", "instructor boolean required");
  }
  const user = await admin.auth().getUserByEmail(email);
  const claims = user.customClaims ?? {};
  if (claims.admin) {
    throw new HttpsError(
      "permission-denied",
      "Cannot change an admin via this tool.",
    );
  }
  const next = { ...claims };
  if (instructor) {
    next.instructor = true;
  } else {
    delete next.instructor;
  }
  await admin.auth().setCustomUserClaims(user.uid, next);
  return { email, instructor, uid: user.uid };
});
