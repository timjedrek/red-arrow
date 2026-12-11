# Pre-Lesson app: port to Astro + existing Firebase auth

**Goal:** replace the standalone PHP/SQLite pre-lesson app with a route inside the existing Astro site (`red-arrow`), using the Firebase project `red-arrow-user-auth` for identity, storage and notifications.

**Status of inputs**
- App audited and run locally; 15 findings recorded (see §9).
- Live site auth verified: 556 accounts, 460 students, 11 admins, ~18 sign-ins/30 days.
- Live Firestore rules fetched: `allow read, write: if request.auth != null` for `/{document=**}` — **everything is writable by any signed-in user today**.
- No SQLite database exists locally, so there is no production data to migrate.

---

## 1. Target architecture

```
Browser (Astro page /prelesson, prerendered shell)
  ├─ Firebase JS SDK: onAuthStateChanged (page gating only)
  └─ fetch POST /api/prelesson  { action, ...payload }   // same-origin, credentials: 'include'

Astro API route (server, node adapter on Firebase)
  ├─ verifySessionCookie()      -> uid, email, claims   (shared src/lib/api-auth.ts)
  ├─ users/{uid}                -> student / instructor / admin profile
  ├─ Firestore (Admin SDK)      -> sheets, fleet, rate counters, audit
  └─ writes notification job    -> functions trigger (email / SMS / webhook)

Firestore security rules
  └─ prelesson_* : deny all client access (server-only via Admin SDK)
```

No PHP, no SQLite, no public data files, no custom session tokens.

---

## 2. Identity and roles

| Actor | Identity | Authorization source |
|---|---|---|
| Student | Firebase `uid` | `users/{uid}.student === true` |
| Instructor (CFI) | Firebase `uid` | custom claim `instructor: true` (the gate); CFI cert + expiry captured per solo sign (§5), never stored as profile |
| Admin / dispatch | Firebase `uid` | custom claim `admin: true` (already exists) |

Rules:
- Redirect to `/signin?next=/prelesson` when no user.
- Students with `student: false` see the existing "contact an admin" notice.
- Instructor identity is **never** typed. Display name comes from `users/{uid}.name`.
- Admin can review/delete/fleet; only a user with `instructor` can sign a solo.
- Matching students to instructors uses `instructorUid`, with legacy display-name fallback only for imported data.

**New callable** `setInstructorRole` (v2 `onCall`, admin-only, mirrors `addAdminRoleSecondGen`):
`{ email, instructor: boolean }`
- Sets/removes the `instructor` custom claim. Pure gate management — CFI certificate data is not stored on profiles; it is captured and validated at solo-sign time (§4/§5).

The 7 CFIs currently in `prelesson-app/config.php` are matched by email; create accounts for any that don't exist and grant the claim.

`setInstructorRole` is the **single role-grant tool for the whole site**: the ePOA port gates on the same `instructor: true` claim and reuses this callable plus one shared seed script (12 `@flyredarrow.com` staff + 7 CFIs in one pass, incl. verification emails for unverified staff). Phase 0 does the seeding.

---

## 3. Firestore data model

```
users/{uid}
  email, name, student, pending,
  updatedAt                                // no role or CFI fields — the gate is the Auth claim

prelesson_sheets/{id}                       // auto-id
  uid, studentName, studentEmail,
  flightDate (YYYY-MM-DD), tail,
  instructorUid, instructorName,
  submittedAt (Timestamp), summary (map), data (map),
  review (map|null), reviewBy, reviewAt,
  soloStatus: null|'requested'|'authorized'|'declined',
  solo (map|null),    // { cert, certExp, attest, signedAt, signedBy } — captured at sign time
  ip, ipHash,
  notifiedAt (Timestamp|null)

prelesson_fleet/{tail}
  tail, bewW, bewArm, maxW, utilW, insp (map),
  byUid, byName, updatedAt

prelesson_audit/{id}
  action, sheetId, byUid, byName, at, detail

prelesson_rate/{uid}
  windowStart (Timestamp), count
```

Queries: `where uid ==`, `orderBy submittedAt desc`, `where soloStatus == 'requested'`. Composite indexes in `firestore.indexes.json`.

Signature PNG stays base64 in the sheet doc (200 KB cap, doc limit 1 MiB is safe). `sheetSha256` is computed over canonical `data` on the server.

---

## 4. API surface (1:1 with `api.php`)

Single route `POST /api/prelesson`, body `{ action, ... }`, session cookie required on every action (verified server-side via the shared `src/lib/api-auth.ts`).

| action | who | change from PHP |
|---|---|---|
| `submit` | student (`student:true`) | uid from token; profile name; rate limit per uid |
| `mine` | student | `where uid == token.uid` |
| `sheet` | owner or instructor/admin | ownership by uid |
| `fleet` | any signed-in | unchanged shape |
| `instructors` | any signed-in | built server-side from Auth claims (`auth.listUsers()` filter — claims aren't queryable in Firestore) |
| `list` | instructor/admin | filter `open|done|solo|all` |
| `review` | instructor/admin | `reviewBy` from token |
| `delete` | **admin only** | writes `prelesson_audit` |
| `save_fleet` | instructor/admin | `byUid` from token |
| `solo_sign` | instructor | payload carries `cert` + `certExp` + `attest`; must be `sheet.instructorUid` or admin |

Removed: `login`, `logout` (Firebase Auth), `student_key`, `token`.

Response shapes unchanged so the front end ports with minimal edits.

---

## 5. Authorization and validation rules

Server-side (zod or hand-rolled, no new heavy deps):
- `tail`: `/^N[0-9A-Z]{1,5}$/`
- `flightDate`: `YYYY-MM-DD`, within -7 / +60 days
- solo sign payload: `cert`: `/^\d{6,9}$/`; `certExp`: `MM/YYYY`, not in the past — the CFI certificate is captured fresh on every sign (stored in the sheet's `solo` map)
- signature: `data:image/png;base64`, PNG magic bytes, ≤ 200 KB
- body ≤ 300 KB (same as PHP)
- `attest === true` required to authorize
- solo re-sign blocked by a Firestore **transaction** on `soloStatus === 'requested'`

Rate limits (replacing the IP-only bucket):
- 20 submissions per uid per hour
- 30 submissions per IP per hour (kept as a second gate)
- 1 notification batch per sheet; `notifiedAt` makes the trigger idempotent
- SMS only to numbers already on an instructor profile — never to a student-supplied number

---

## 6. Notifications

Move out of the request path:

1. `submit` writes the sheet and returns.
2. Firestore trigger `onDocumentCreated('prelesson_sheets/{id}')` in `functions/index.js`:
   - resolves recipients (picked instructor + `notify_always` from config doc `prelesson_config/settings`)
   - email via **Resend** HTTP API (secret `RESEND_API_KEY`), sending from `no-reply@flyredarrow.com`
     - verify a sending subdomain (`mail.flyredarrow.com`) in Resend, not the root: SPF is `v=spf1 include:spf.protection.outlook.com -all` and must not be edited
     - add Resend's SPF include + DKIM on the subdomain; add a DMARC record (currently absent)
   - SMS via Twilio REST (same payload as today; A2P 10DLC still required)
   - Teams/Slack webhook unchanged
   - sets `notifiedAt`
3. Config moves from `config.php` to `prelesson_config/settings` (instructors, notify_always, app_url, flags), editable by admins.

Default `email_full_sheet` to **false**; it currently mails full student PII to personal Gmail/Hotmail addresses.

---

## 7. Front-end port

Copy the existing single-page UI nearly verbatim — it is the most tested part.

```
src/pages/prelesson.astro          shell + StudentLayout, export const prerender = true
src/styles/prelesson.css           the <style> block from index.html
src/scripts/prelesson/app.ts       boot, auth state, tab routing
src/scripts/prelesson/api.ts       fetch wrapper: same-origin, credentials: 'include' (session cookie)
src/scripts/prelesson/form.ts      steps, validation, localStorage draft (keep)
src/scripts/prelesson/calc.ts      winds/PA/DA, W&B, envelope plotting (keep)
src/scripts/prelesson/signature.ts signature pad (keep)
src/scripts/prelesson/render.ts    mine/instructor lists, esc() helpers (keep)
```

Changes:
- `deviceKey` localStorage → `uid` from `onAuthStateChanged`.
- `api.php` → `/api/prelesson`, same-origin fetch with `credentials: 'include'`; server verifies the existing `session` cookie (from `POST /api/auth/signin`) via shared `src/lib/api-auth.ts` — no per-call token fetch.
- Delete the instructor password screen; replace with "Sign in with your Red Arrow account".
- Prefill "Completed by" from the profile; still editable in the sheet data.
- Instructor picker from `instructors` action; store `instructorUid`.
- Solo sign: prefill `cert`/`certExp` from the instructor's last signed sheet (fallback: localStorage); confirm-or-edit — captured fresh on every endorsement.
- Add a **Pre-Lesson** nav item on `/dashboard` for signed-in students; `/instructors` admin page for role claims.

Prerender the shell so the page is not behind a 2–6 s SSR cold start; all data already comes from the client.

---

## 8. Files to add / change

| Path | Change |
|---|---|
| `src/pages/prelesson.astro` | new page |
| `src/scripts/prelesson/*.ts` | new client modules |
| `src/styles/prelesson.css` | new |
| `src/pages/api/prelesson.ts` | new endpoint |
| `src/lib/prelesson/{schema,sheets,fleet,rate,notify,types}.ts` | new server modules |
| `src/lib/api-auth.ts` | shared server auth lib: `verifySessionCookie` + `requireRole` (used by the ePOA port too) |
| `src/pages/instructors.astro` | new admin UI |
| `functions/index.js` | `setInstructorRole`, sheet-created trigger |
| `firestore.rules` | **new file** (currently console-only); shared with the ePOA port — it adds its `sessions/**` deny-all block here |
| `firestore.indexes.json` | new; shared — ePOA adds its `sessions` composite index (instructorId + updatedAt) |
| `firebase.json` | add `firestore` block + security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy); the ePOA port adds a `storage` block separately |
| `src/pages/dashboard.astro` | nav link |
| `src/firebase/server.ts` | reuse; no change expected |

Deployment note: the project has **no rules file in git** and the console rules are wide open. Fetch the live ruleset (done, saved as baseline), commit it, then add locked `prelesson_*` rules. Deploying rules replaces the console version — run `firebase deploy --only firestore:rules` deliberately, not as a side effect. This hardening is the **prerequisite for the ePOA port too** — its `sessions/**` deny-all + composite index land in these same files.

---

## 9. Audit findings → disposition

| # | Finding | How the port resolves it |
|---|---|---|
| 1 | DB downloadable | eliminated — no file storage |
| 2 | Instructor name spoofing via shared password | eliminated — identity from token |
| 3 | Any CFI signs any solo; no cert expiry check | `instructorUid` match + cert/expiry validation |
| 4 | Password brute force | Firebase Auth throttling (+ optional App Check) |
| 5 | IP-only rate limit → global DoS behind proxy | per-uid limit, IP as secondary |
| 6 | Notification abuse / arbitrary SMS | trigger + caps + SMS allowlist |
| 7 | 12 h instructor token in localStorage | SDK-managed tokens, no custom token |
| 8 | Shared password can delete sheets | admin-only delete + audit log |
| 9 | Public fleet data | signed-in only |
| 10 | Instructor enumeration | auth-gated endpoint |
| 11 | Missing security headers | `firebase.json` headers |
| 12 | Full PII in email | `email_full_sheet` defaults false |
| 13 | No server-side format validation | zod-style schema (§5) |
| 14 | Tokens outlive passwords | `revokeRefreshTokens` on role change |
| 15 | Plaintext PII/signatures | Firestore at rest + retention policy |

Also inherited from the site: **all 556 accounts can read/write every Firestore document today**. Decision taken: **full site-wide hardening (option B) happens in phase 1**, before any prelesson code is written. That means a committed `firestore.rules`, server-only writes, and refactoring the three client writes (`createFirebaseUser`, approve student, remove student) into callables.

### 9b. Rules hardening scope (option B)

Target rules:

```
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn()   { return request.auth != null; }
    function isAdmin()    { return signedIn() && request.auth.token.admin == true; }
    function isInstructor(){ return signedIn() && request.auth.token.instructor == true; }

    match /users/{uid} {
      allow read:  if signedIn() && (request.auth.uid == uid || isAdmin());
      allow write: if false;                 // Admin SDK / callables only
    }
    match /resources/{id} {
      allow read:  if signedIn();
      allow write: if isAdmin();
    }
    match /prelesson_sheets/{id}  { allow read, write: if false; }
    match /prelesson_fleet/{id}   { allow read, write: if false; }
    match /prelesson_audit/{id}   { allow read, write: if false; }
    match /prelesson_rate/{id}    { allow read, write: if false; }
    match /prelesson_config/{id}  { allow read, write: if false; }
  }
}
```

This breaks three client-side writes, which move to callables/endpoints:

| Current code | Replacement |
|---|---|
| `dashboard.astro` → `setDoc(users/{uid})` | extend `POST /api/auth/signin` to upsert `users/{uid}` server-side on first sign-in (no new endpoint) |
| `students.astro` → `setDoc({student:true})` | callable `setStudentStatus { email, student }` (admin only) |
| `pending-students.astro` → same | same callable |
| `rejected-students.astro` → same | same callable |

`addAdminRoleSecondGen` already runs server-side and needs no change.

Rollout care: the live ruleset must be exported and committed first (captured: ruleset `34b24cc0-…`, one permissive rule). Deploy rules and the refactored pages in the same release, then re-test `/dashboard`, `/students`, `/pending-students` as both admin and student.

Custom-claim changes (instructor/admin) only appear in a new ID token — call `getIdToken(true)` after the callable returns, or re-sign-in.

---

## 10. Testing

- `npm run check` (astro check) + TypeScript on new modules.
- Firebase emulators: `firebase emulators:start --only auth,firestore,functions`.
- Rules tests with `@firebase/rules-unit-testing`:
  - unauthenticated read/write denied on `prelesson_*`
  - student cannot read another student's sheet
  - student cannot write sheets directly
  - instructor cannot list without claim
  - admin-only `delete` and `prelesson_audit`
- API tests against a verified session cookie: submit, mine, foreign sheet 404, solo cross-sign 403, expired cert 400, re-sign 409, oversized body 413, rate limit 429.
- Manual: full sheet, solo request → instructor sign → student sees authorization, fleet save → prefill.
- Port the 15 audit cases into regression tests where they still apply.

---

## 11. Rollout

1. Deploy to a preview channel (`npm run deploy:dev`), test with 2 instructors + 3 students.
2. Enable the `instructor` claims (Phase 0 seed script covers ePOA staff too).
3. Deploy API + page + rules + indexes + functions in one release.
4. Add nav link / share URL; keep PHP version offline (not hosted) for 30 days as reference.
5. Remove `prelesson-app/` from the repo after sign-off.

Rollback: remove the nav link; the PHP app was never publicly deployed, so no data or users need reverting. The only irreversible step is the rules change — take a ruleset backup first (already captured).

---

## 12. Phases and effort

| Phase | Work | Est. |
|---|---|---|
| 0 | Confirm decisions (§13), commit baseline ruleset, seed instructor claims + verification emails (shared script: 12 staff + 7 CFIs — claims only, no profile data) | 0.5 d |
| 1 | **Shared auth & rules hardening (option B) — prerequisite for the ePOA port too:** `firestore.rules` + `firestore.indexes.json`, `src/lib/api-auth.ts` + `whoami` spike, `setStudentStatus` callable, extend `/api/auth/signin` to upsert `users/{uid}`, refactor `dashboard` / `students` / `pending-students`, rules tests | 1.5 d |
| 2 | Prelesson API skeleton, token verification, Firestore helpers, indexes | 1 d |
| 3 | Student flow: submit / mine / sheet / fleet, rate limits | 1.5 d |
| 4 | Instructor flow: list / review / fleet / solo sign + transaction | 1.5 d |
| 5 | Resend domain verification, notification trigger, config doc | 1 d |
| 6 | Front-end port (markup, CSS, form/calc/signature modules) | 1.5 d |
| 7 | Admin/instructor UI, nav, CSP headers, final test pass | 1 d |
| 8 | Pilot, fixes, deploy | 0.5 d |

~10 working days.

Conservative order: phase 1 ships on its own (it hardens the existing site and is independently valuable), then prelesson builds on closed rules. Phase 0 seeding + phase 1 are shared infrastructure — the ePOA port must not start until they ship.

---

## 13. Decisions

Resolved:

1. **Student login required** — yes. 460 approved students already exist; no anonymous auth, no device keys.
2. **Email provider** — Resend, sending from a verified `mail.flyredarrow.com` subdomain.
3. **SMS** — out of v1. Email + Teams/Slack webhook only; Twilio stays behind a flag until A2P 10DLC clears.
4. **Solo signing** — instructors only. Admins can review, delete and edit fleet, but cannot sign.
5. **Rules hardening** — option B, full site-wide cleanup in phase 1 (shared prerequisite for the ePOA port).

Assumed until changed:

6. **Retention** — 24 months active in Firestore, then a scheduled function exports the sheet (JSON + signature) to Cloud Storage and deletes the doc. Say otherwise if you want sheets kept indefinitely; storage cost is negligible either way, this is a PII decision.
