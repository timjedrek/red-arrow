/**
 * Red Arrow callable functions.
 *
 * addAdminRoleSecondGen was removed: it duplicated the SSR
 * /api/admin/roles route as a second, legacy attack surface and
 * returned raw Admin SDK error messages to callers. No client
 * called it. Role changes go through src/pages/api/admin/roles.ts.
 */

const admin = require("firebase-admin");
admin.initializeApp();
