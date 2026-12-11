#!/usr/bin/env node
/**
 * Seed custom claims for Red Arrow instructors.
 *
 * - `instructor: true` on every @flyredarrow.com account
 * - `instructor: true` + `admin: true` on joeyk2k@gmail.com
 * - `--links`: also mint email-verification links for unverified staff
 *   (printed for Joe to forward manually)
 *
 * Auth: reuses the firebase CLI's stored OAuth refresh token — no service
 * account needed. Run from repo root:
 *   node scripts/seed-claims.mjs --dry   # print planned actions only
 *   node scripts/seed-claims.mjs         # apply claims
 *   node scripts/seed-claims.mjs --links # apply + print verification links
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PROJECT = "red-arrow-user-auth";
const STAFF_DOMAIN = "@flyredarrow.com";
const ADMIN_EMAIL = "joeyk2k@gmail.com";
const DRY = process.argv.includes("--dry");
const LINKS = process.argv.includes("--links");

/* firebase-tools' embedded public OAuth client (see node_modules/firebase-tools/lib/api.js) */
const CLIENT_ID = "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com";
const CLIENT_SECRET = "j9iVZfS8kkCEFUPaAeJV0sAi";

const configstore = path.join(os.homedir(), ".config/configstore/firebase-tools.json");
const refresh = JSON.parse(fs.readFileSync(configstore, "utf8"))?.tokens?.refresh_token;
if (!refresh) {
  console.error("No firebase CLI refresh token found — run `firebase login` first.");
  process.exit(1);
}

const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    refresh_token: refresh,
    grant_type: "refresh_token",
  }),
});
const { access_token: token } = await tokenRes.json();
if (!token) {
  console.error("Token refresh failed:", JSON.stringify(await tokenRes.json()));
  process.exit(1);
}

const idp = `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}`;
const post = async (endpoint, body) => {
  const res = await fetch(`${idp}/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${endpoint} ${res.status}: ${json.error?.message ?? res.statusText}`);
  return json;
};

/* Enumerate via `firebase auth:export` (accounts:query caps at 500 users). */
const EXPORT = process.argv.find((a) => a.startsWith("--export="))?.split("=")[1] ?? "/tmp/opencode/auth-export.json";
if (!fs.existsSync(EXPORT)) {
  console.error(`Missing export file: ${EXPORT}\nRun: firebase auth:export ${EXPORT} --format=json --project ${PROJECT}`);
  process.exit(1);
}
const users = JSON.parse(fs.readFileSync(EXPORT, "utf8")).users.map((u) => ({
  localId: u.localId,
  email: u.email,
  emailVerified: u.emailVerified ?? false,
  customAttributes: u.customAttributes,
}));

const targets = users.filter((u) => u.email === ADMIN_EMAIL || u.email?.endsWith(STAFF_DOMAIN));

console.log(`Auth users: ${users.length} · staff targets: ${targets.length}\n`);

const rows = [];
for (const u of targets) {
  const isAdmin = u.email === ADMIN_EMAIL;
  const claims = u.customAttributes ? JSON.parse(u.customAttributes) : {};
  const next = { ...claims };
  if (!next.instructor) next.instructor = true;
  if (isAdmin) next.admin = true;

  const action = `${u.email} → ${JSON.stringify(next)}`;
  if (DRY) {
    rows.push([u.email, `(${u.emailVerified ? "verified" : "UNVERIFIED"}) DRY: would set ${JSON.stringify(next)}`]);
    continue;
  }

  await post("accounts:update", {
    localId: u.localId,
    customAttributes: JSON.stringify(next),
  });
  rows.push([u.email, `claims set: ${JSON.stringify(next)} ${u.emailVerified ? "" : "(UNVERIFIED)"}`]);
}

for (const [email, msg] of rows) console.log(`${email.padEnd(32)} ${msg}`);

/* Mint verification links for unverified staff (apply mode + --links only).
   Uses the public Identity Toolkit endpoint (project-scoped variant requires
   a target-user idToken) — the standard verification email is sent directly. */
if (!DRY && LINKS) {
  const unverified = targets.filter((u) => !u.emailVerified);
  console.log(`\nSending verification emails to ${unverified.length} unverified staff:`);
  for (const u of unverified) {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${process.env.FIREBASE_WEB_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestType: "VERIFY_EMAIL", email: u.email }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(`sendOobCode ${u.email} ${res.status}: ${json.error?.message}`);
    console.log(`  sent → ${u.email}`);
  }
}

if (DRY) console.log("\nDry run only — re-run without --dry to apply.");
