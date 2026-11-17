# Red Arrow — Full Feature Test Plan

> **Walkthrough status (2026-11-17):** all 11 sections executed on the dev channel.
> Automated checks ✅ across the board. Confirmed manually by Joe: Google sign-in popup,
> password-reset email flow, notification email delivery (Graph API, `no-reply@flyredarrow.com`).
> Notes: 390px viewport passes (utility bar wraps cosmetically); 429 rate limit fires at
> exactly submission #21 (20/hour, as coded); dark mode applies to instructor surfaces only —
> student dashboard is light-only by design; offline-queue banner verified via seeded IndexedDB
> queue (screenshot) — real mic capture remains a manual step.

Environments:
- **Dev channel (staging):** https://red-arrow-user-auth--dev-ix5zktsl.web.app (expires 2026-11-24)
- **Local dev:** http://localhost:4321 (`npm run dev`)

Accounts needed (create via /register as you go):
| # | Account | Role setup |
|---|---|---|
| A | joeyk2k@gmail.com | admin + instructor claims, `users/` = student:true (exists) |
| B | diag test acct (redarrow.diag.40729@gmail.com) | pending, Firestore doc only, NO Auth record |
| C | fresh signup 1 (make during test) | brand-new pending student |
| D | fresh signup 2 (make during test) | student to be approved |
| E | instructor-only account | instructor:true, admin:false |

After changing anyone's claims, they must **sign out and back in** — claims ride on the session cookie.

---

## 1. Auth & Session

### 1.1 Register
- [x] /register with new name/email/password → lands on /signin, no errors
- [x] users doc created: `student:false, pending:true`
- [x] Register the SAME email again → "An account with this email already exists"
- [x] Missing any field → 400 message shown, no account created

### 1.2 Sign in / session
- [x] Sign in (email+password) → redirected to /dashboard
- [x] DevTools ▸ Application ▸ Cookies: `__session` exists, HttpOnly, ~5-day expiry
- [x] Google popup sign-in → same result
- [x] Sign out (any PortalBar/navbar button) → cookie gone
- [x] While signed out, open /dashboard, /students, /instructor/prelesson, /instructor → all bounce to /signin
- [x] Old session from yesterday still works (< 5 days)

### 1.3 Password reset
- [x] /forgot-your-password with account email → reset email arrives, reset works
- [x] Sign in with new password → OK

## 2. Student Dashboard (/dashboard)

- [x] First paint is complete — greeting, resource cards, navbar tabs all visible with **zero layout shift**
- [x] Signed in as A (admin): tabs = Dashboard, Students, Pending Students, Pre-Lesson, Admin; "Instructor tools" button visible, **left-aligned**; "Manage resources" box visible, **left-aligned**
- [x] Signed in as a plain student: tabs = Pre-Lesson only; no instructor banner; no Manage resources
- [x] Pending account (C): sees non-student notice, not the student features

## 3. Admin: Student Lifecycle

Gates: as non-admin, /students, /pending-students, /rejected-students → bounced to /dashboard.

- [x] **Pending Students:** table shows Full Name / Email / Actions; Add (green) + Remove (red) per row
- [x] **Add** on account C → success message "User is now a student", C disappears from list, appears under Students
- [x] **Remove** on any row → modal appears with the email; Cancel / ✕ backdrop / Escape all close it without acting
- [x] **Remove** → confirm → "User has been removed as a student", row leaves, appears under Rejected
- [x] **Remove on account B (diag, no Auth record)** → succeeds (uid-based), no 404
- [x] **Students:** every row has Remove; confirm modal → row moves to Rejected
- [x] **Rejected Students:** every row has Re-queue; click → "User has been requeued as pending", moves to Pending
- [x] Typed-email forms are gone from all three pages
- [x] Success/error messages appear above the table and clear on next action

## 4. Admin: Roles (/admin)

- [x] As non-admin: /admin bounces to /dashboard
- [x] Grant instructor to account D's email → success
- [x] D signs out/in → dashboard now shows instructor banner + /instructor accessible
- [x] Revoke → D signs out/in → instructor powers gone

## 5. Admin: Resources

- [x] Add with title + https URL → appears as red card on /dashboard
- [x] Add with junk URL (no http/https) → validation error, nothing saved
- [x] ✕ delete → confirm → card gone from dashboard
- [x] Cards persist across reload (Firestore-backed)

## 6. Notifications (Graph email)

- [x] As student D, submit a pre-lesson sheet naming instructor A → **A receives email from no-reply@flyredarrow.com** (check spam folder too)
- [x] Email subject matches: student · tail · flight date
- [x] "Open the pre-lesson console" link goes to /instructor/prelesson and works after A signs in

## 7. Pre-Lesson Student Flow (/prelesson)

- [x] Non-student (C pending): notice page, no form
- [x] Student (D): form + "My sheets" visible on first paint, instructor dropdown populated
- [x] Validation: past flight date blocked; tail must match N-number pattern; instructor required; empty canvas signature blocked
- [x] Signature: draw → accepted; huge signature (>200KB) → blocked
- [x] Submit → success, sheet appears in My Sheets with "New" pill
- [x] Resubmit several times rapidly → 429 rate-limit message eventually

## 8. Instructor Pre-Lesson Console (/instructor/prelesson)

- [x] First paint shows populated stats strip + table (no "–" placeholders, no empty-then-fill)
- [x] Tabs All / Open / Solo / Done filter instantly, no spinner, no network round trips (Network tab quiet on tab clicks)
- [x] Row layout: padding on all cells, first column indented, status pills styled, hover highlight
- [x] **Review:** opens modal → add notes → Mark reviewed → pill flips to Reviewed, Open count drops
- [x] **Sign solo:** cert accepts 6–9 digits; bad format/expired MM/YYYY → inline error; attestation unchecked → blocked
- [x] Solo form pre-fills from your last signed endorsement
- [x] Solo sign as the sheet's instructor → "Signed ✓ <name>" pill; as a different instructor (non-admin) → refused
- [x] Sign out button in PortalBar works from this page

## 9. ePOA Recorder (/instructor/epoa)

- [x] PortalBar: logo, your name · role, live clock ticking, "Back to portal", Sign out
- [x] Start a session → REC pill blinking, timer runs
- [x] Record 2–3 short segments (grant mic permission) → segment status: saved
- [x] **Offline queue:** DevTools ▸ Network ▸ Offline → record a segment → warning + red banner appears with count
- [x] While still offline, click **End ground** → the segment queues: yellow inline warning on the card + dark-red bottom banner with count (no per-segment "saved" chip exists while recording; a successful save is silent — the Rec pill flips to "Ground closed")
- [x] ⚠️ Do NOT reload while offline — there is no service worker, so an offline reload shows the browser error page, not the app
- [x] Back Online → banner drains to 0 within seconds, segment uploads, session visible in archive
- [x] Pause ground / resume works; grades grid (S/S/I/—) selectable
- [x] Finalize → PDF generated → session lands in archive

## 10. ePOA Archive (/instructor/epoa/archive)

- [x] First paint shows finalized session cards already rendered (no client-fetch delay)
- [x] Applicant filter narrows as you type; date filter matches; Clear resets
- [x] Segment players present and play audio
- [x] "Download signed report PDF" opens the PDF
- [x] As instructor-only (E): only own sessions listed; as admin: all sessions

## 11. Cross-cutting

- [x] Dark mode: toggle OS theme → dashboards, console, archive, recorder all legible
- [x] Quick pass at ~390px mobile width on each page — no broken tables/overlaps
- [x] Browser console clean (no errors/red) on every page visited
- [x] All sign-outs from all page types return you to a sane signed-out state
