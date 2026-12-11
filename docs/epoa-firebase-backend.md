# ePOA: abandon Apps Script → Firebase backend on site auth

## Goal

Replace the Apps Script + Google Sheet + Google Drive backend of the ePOA phase-check app
(`public/epoa/index.html`) with Firestore + Cloud Storage, gated by the site's existing
Firebase Auth session cookies. Add the audio-reliability fixes, PDF auto-archive at
Finalize, and a school-facing archive page. Transcripts are an optional follow-on phase.

## Current state (facts from code)

- `public/epoa/index.html` — 2392-line standalone vanilla-JS app served at `/epoa`
  (firebase.json sets `Cache-Control: no-cache` + `Permissions-Policy: microphone=(self)`).
- Backend today: one Apps Script web app (`window.EPOA_CONFIG.api`, line 360) storing
  sessions in a Google Sheet and 5-min audio segments in Tomas's Drive. Body carries a
  shared PIN; web app deployed "Anyone"; credentials = Tomas's deployment OAuth grant.
- Session model (`newSession`, line 1394): flat JSON — id, poa/poaCode/poaName, cert,
  applicant, date, aircraft, instructor/instructorId, status draft→active→debrief→final,
  startedAt/endedAt/groundEndedAt/groundMs/flightMs, outcome, debrief, grades{}, notes{},
  checks{}, qs{}, ktd[], ktAsked{}, events[], audio[], autoResumes, recMs, updatedAt.
- Recording: `SEG_MS = 5*60*1000` rotation (line 977), 24 kbps, `storeSeg` (line 1157)
  base64-POSTs each segment; failed uploads kept in memory only (`LocalAudio`, line 986)
  — lost on page close. No `mr.onerror`, no wake lock, no watchdog → the reported
  "only 5 min captured" bug (screen lock silently kills recording; UI keeps showing Rec).
- `finalize()` (line 1436) locks the record; `exportPDF()` (line 1956) builds the POA PDF
  client-side with jsPDF — manual download only, never stored anywhere.
- "All records" list is per-device localStorage (`epoa.sessions`).
- Site auth already exists: `src/pages/api/auth/signin.ts` — Bearer ID token →
  `verifyIdToken` → `createSessionCookie` (5 days) → `session` cookie; `signout.ts`,
  `register.ts`; admin SDK initialized in `src/firebase/server.ts`. `firebase-admin ^14.5`
  in root package.json.
- Project constraints: npm (not pnpm), deploy via mise node@22-wrapped Firebase CLI,
  `.npmrc` legacy-peer-deps, functions runtime nodejs22 (not touched by this plan —
  API routes run in the Astro SSR backend).

## Decisions needed from client (Phase 0 — blockers)

1. ~~Instructor accounts~~ **Resolved by DB check**: 556 Auth accounts exist, zero
   custom claims, no instructor concept in the data model (`users/{uid}` docs hold only
   `email, name, uid, student, pending`). 12 `@flyredarrow.com` staff accounts exist
   incl. `tomas@` (only 4 email-verified). Decision: gate on the **`instructor: true` custom claim** in the verified session
   cookie — set only by the admin SDK via the shared `setInstructorRole` callable
   (prelesson port) and one seed script covering the 12 staff uids. The original
   `instructors/{uid}` collection idea is dropped: the claim rides in every token (no
   per-request Firestore read) and is rules-checkable. The flag must still NOT live in
   `users/{uid}` today: `register.astro` (line 86) writes that doc from the client SDK,
   so existing rules allow signed-in users to write their own user doc — a stored
   `instructor` flag would be self-grantable. The prelesson port's shared hardening
   phase (its Phase 1) sets `users/{uid}` writes to `false` (Admin SDK/callables only);
   the **gate is always the claim in the token, never a Firestore field**. **No domain auto-pass**: signup never confirms mailbox ownership
   (`register.astro` has no email verification), so anyone could register
   `hello@flyredarrow.com` and a domain check would hand them instructor access.
   `email_verified` is NOT required at the gate — flag-only, per-uid. Seed still sends
   verification emails: unconfirmed accounts can't safely password-reset.
2. ~~Archive page~~ **Accepted** — replaces Sheet/Drive as the school's view.
3. ~~OneDrive~~ **Dropped** (implied by 2; revisit via Power Automate only if asked).
4. Transcript: **deferred** — Phase 4 stays optional, built only on request.

## Architecture

- **Auth**: instructors sign in with existing site accounts. The page uses the Firebase
  JS SDK (CDN) email/password → POST existing `/api/auth/signin` → `session` cookie.
  All ePOA API routes verify the session cookie server-side via the shared
  `src/lib/api-auth.ts` (built with the prelesson port), then require
  `claims.instructor === true`. NOTE: no server-side cookie verification exists anywhere
  in the codebase yet (dashboard/students gate client-side); prove it with `whoami.ts`
  first as a 10-minute spike with a real browser cookie before building on it — skip if
  the prelesson port's shared hardening phase already shipped the lib. The shared PIN dies.
- **Firestore** `sessions/{id}` — fields mirror the session JSON 1:1. Indexes on
  `updatedAt`, `status`, `instructorId`. LocalStorage stays as the offline working copy;
  server is source of truth (same offline model as today).
- **Storage** `epoa/{sessionId}/seg-N.webm|mp4`, `poa.pdf`, `transcript.txt` — rules
  deny ALL client access; everything via admin SDK in API routes; reads through signed
  URLs (short expiry) from a redirect route.
- **API routes** `src/pages/api/epoa/` (each: verify session cookie → verify role → validate input):
  - `whoami.ts` GET → `{uid, name, role}` (page boot check)
  - `session.ts` POST → upsert doc (writes enforced to `instructorId === uid` unless admin)
  - `list.ts` GET → sessions for instructor (or all, if admin)
  - `upload.ts` POST → binary body (`sessionId`, `kind: seg|poa`, `seq`, `mime`); size-capped
  - `file.ts` GET → `sessionId` + `name` → 302 to signed URL (~1 h)
  - `transcribe.ts` POST (phase 4) → STT job → `transcript.txt` → link on session
- **Page changes** (`index.html`): `Api.call` → same-origin fetch `credentials:'include'`
  (keep the `Api` err/offline model); `storeSeg` sends binary (delete base64 path);
  Finalize hook: `finalize()` → build PDF → `upload` (kind `poa`) → store link → save;
  records list merges `GET /api/epoa/list`; boot: `whoami` → if 401 show sign-in card
  reusing the device-check UI pattern.

## Phases

### Phase 1 — backend + client swap (~1.5–2 days)
1. **Depends on the prelesson port's Phase 1 (shared site hardening)** — committed
   `firestore.rules` + `firestore.indexes.json` must exist first; ePOA adds its blocks
   to those shared files rather than creating its own. Seed the `instructor: true`
   claim for the 12 `@flyredarrow.com` uids from the auth export via the shared seed
   script (same claim logic as `setInstructorRole`); send verification emails to the
   8 unverified staff accounts. Rules addition: deny all client access to
   `sessions/**` + `sessions` composite index (instructorId + updatedAt) in the
   shared `firestore.rules` / `firestore.indexes.json`.
2. Storage: bucket + `firebase.json` `storage` block + deny-all client rules.
3. Use the shared `src/lib/api-auth.ts`: `verifySessionCookie` + `requireRole`
   checking `claims.instructor === true` — no ePOA-specific auth module. Nothing in
   the codebase verified the cookie server-side yet; prove the lib via the
   `whoami.ts` spike first (already done if the prelesson port shipped first).
4. Routes: whoami, session, list, upload, file (with zod-style manual validation;
   size caps ~5 MB/segment, mime allowlist `audio/webm`, `audio/mp4`, `application/pdf`).
5. Page: swap `Api` transport, `storeSeg` binary, Finalize PDF auto-upload, list merge,
   sign-in card.
6. Keep Apps Script URL as dead fallback config initially; remove after cutover.

### Phase 2 — reliability fixes (ride along, ~0.5–1 day)
- **Wake Lock** (`navigator.wakeLock`) on `startEvent`, release on end/debrief,
  re-acquire on `visibilitychange`. Safari 16.4+ only — feature-detect; on older
  devices fall back to a visible "keep this screen awake" hint.
- **Watchdog**: `mr.onerror` + stale-data check (no `ondataavailable` for >15 s while
  `state==='rec'`) → log event, re-`getUserMedia`, restart segment. Fixes the
  screen-lock silent death.
- **IndexedDB** `epoa.audio` queue: persist every segment pre-upload; background retry
  on reconnect; survives page close (replaces memory-only `LocalAudio` for recovery).
- Device check: add a 3-second record-and-playback round-trip test.
- Failed-upload warnings become a persistent banner, not a 9-second flash.

### Phase 3 — archive page (~0.5 day)
- `/epoa/archive` (SSR, cookie-gated): finalized sessions — inline audio player,
  PDF + transcript links, filter by applicant/date; instructors see own, admin sees all.

### Phase 4 — transcript (optional, ~0.5 day)
- `transcribe.ts`: on Finalize (or manual button) fetch segments → Whisper API
  (`OPENAI_API_KEY` in .env) → `transcript.txt` → Storage → link on session.
  v1 ships transcript as its own file; PDF stays as-is.

### Phase 5 — migration + cutover (~0.5 day)
- Sheet → JSON → Firestore (Tomas exports CSV or sends Apps Script source; small
  import script). Drive folder → Storage one-time copy (service-account share or zip),
  or freeze legacy events with read-only links.
- `npm run deploy:dev` first (client UAT), then live deploy.
- Remove PIN/`epoa.api` code paths after client signs off.

## Security notes (never cut)

- Role check server-side on every route — the `instructor: true` custom claim, decoded
  from the verified session cookie by the shared `api-auth.ts` lib. Claims are set only
  by the admin SDK (via `setInstructorRole` / the shared seed script), so the gate is
  safe immediately. **Never gate on a field in `users/{uid}`** — before the shared
  hardening phase, the client SDK can write that doc at registration (self-grantable);
  after it, the field would still mean a Firestore read per request. Privileges never
  live in `users/{uid}`. **Never grant access by email pattern**
  (registration does not confirm ownership, so `hello@flyredarrow.com` can be
  registered by anyone). Random site registrants must NOT be able to write sessions or
  fetch signed URLs.
- Storage rules deny all client access (signed URLs are the only read path).
- Upload size caps + mime allowlist; session payloads validated before Firestore write.
- Signed URLs short-expiry (1 h) — archive page generates fresh links per view.

## Testing

- `npm run check` + `npm run build` per phase.
- Device matrix on dev channel: desktop Chrome, iPad Safari (mp4/mic path), Android Chrome.
- Failure drills: screen lock mid-oral (watchdog recovers), network cut mid-oral
  (IndexedDB queue drains later), page closed mid-event (resume flow), cookie expired
  (sign-in card preserves local session state).
- One full live phase check end-to-end, PDF lands in Storage, archive page plays audio.

## Out of scope / later

- OneDrive push (Power Automate or Graph) if client insists.
- Server-side PDF rendering (replace jsPDF), Firestore offline SDK.
- Per-element timestamps, multi-school tenancy.

## Estimate

Phases 1–3 ≈ 3–4 days of build (−0.5 d if the prelesson port's shared hardening phase
already shipped rules, `api-auth.ts` and claim seeding); phase 4 + 0.5 day; phase 5 + 0.5 day.
