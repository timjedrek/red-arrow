import type { APIRoute } from "astro";
import { createHash } from "node:crypto";
import { app } from "../../firebase/server";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { verifySession } from "../../lib/api-auth";
import { notifyInstructor } from "../../lib/prelesson/notify";
import {
  validBodySize,
  validCert,
  validCertExp,
  validFlightDate,
  validInstructorPayload,
  validSignature,
  validTail,
} from "../../lib/prelesson/schema";
import {
  audit,
  checkRate,
  createSheet,
  deleteSheet,
  getFleet,
  getSheet,
  instructors,
  lastSoloFor,
  listSheets,
  mineSheets,
  reviewSheet,
  saveFleet,
  soloSign,
  type SheetFilter,
} from "../../lib/prelesson/sheets";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const POST: APIRoute = async ({ request, url }) => {
  const claims = await verifySession(request);
  if (!claims) return json({ error: "Sign in required" }, 401);

  const isAdmin = claims.admin === true;
  const isInstructor = claims.instructor === true || isAdmin;
  const raw = await request.text();
  const sizeError = validBodySize(raw);
  if (sizeError) return json({ error: sizeError }, 413);

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const action = body["action"] as string;
  const uid = claims.uid;
  const name = (claims.name as string) ?? (claims.email as string) ?? uid;
  console.log(
    `prelesson ${action} uid=${uid} instructor=${claims.instructor === true} admin=${claims.admin === true}`,
  );

  const check = (errs: (string | null)[]) => {
    const msg = errs.find(Boolean);
    return msg ? json({ error: msg }, 400) : null;
  };

  try {
    /* users/{uid} lookup for student-gated actions */
    const userSnap = await getFirestore(app).doc(`users/${uid}`).get();
    const isStudent = userSnap.exists && userSnap.data()!["student"] === true;
    switch (action) {
      /* ---------- student ---------- */
      case "submit": {
        if (!isStudent) return json({ error: "Approved students only" }, 403);
        const err = check([
          validFlightDate(body["flightDate"]),
          validTail(body["tail"]),
          validInstructorPayload(body["instructor"]),
          validSignature(body["signature"]),
        ]);
        if (err) return err;
        const ok = await checkRate(uid);
        if (!ok) return json({ error: "Too many submissions — try again later" }, 429);
        const instructor = body["instructor"] as { uid: string; name?: string };
        const data = (body["data"] as Record<string, unknown>) ?? {};
        const solo = data["frat_dualSolo"] === "1";
        const report = typeof body["report"] === "string" ? body["report"] : "";
        const ip =
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        const id = await createSheet({
          uid,
          studentName: (userSnap.data()!["name"] as string) ?? name,
          studentEmail: (claims.email as string) ?? "",
          flightDate: body["flightDate"] as string,
          tail: body["tail"] as string,
          instructorUid: instructor.uid,
          instructorName: instructor.name ?? "",
          summary: (body["summary"] as Record<string, unknown>) ?? {},
          data,
          report,
          soloStatus: solo ? "requested" : null,
          ip,
          ipHash: createHash("sha256").update(ip).digest("hex"),
        });
        await notifyInstructor(
          {
            instructorUid: instructor.uid,
            studentName: (userSnap.data()!["name"] as string) ?? name,
            flightDate: body["flightDate"] as string,
            tail: body["tail"] as string,
            sheetId: id,
            solo,
            report,
          },
          /* Behind Firebase Hosting the SSR function sees the internal
             listener as url.origin (localhost:4321) — use the configured
             public SITE instead. */
          (import.meta.env.SITE ?? url.origin).replace(/\/$/, ""),
        );
        return json({ ok: true, id });
      }

      case "mine": {
        if (!isStudent) return json({ error: "Approved students only" }, 403);
        return json({ sheets: await mineSheets(uid) });
      }

      /* ---------- any signed-in ---------- */
      case "fleet":
        return json({ fleet: await getFleet() });

      case "instructors":
        return json({ instructors: await instructors() });

      /* ---------- instructor / admin ---------- */
      case "list": {
        if (!isInstructor) return json({ error: "Instructors only" }, 403);
        const filter = ((body["filter"] as string) ?? "all") as SheetFilter;
        if (!["all", "open", "solo", "done"].includes(filter)) {
          return json({ error: "Invalid filter" }, 400);
        }
        /* Instructors see only sheets assigned to them; admins too, unless
           they flip the console's "Show all" toggle. honey: in-memory filter
           instead of a composite-index query — fine at flight-school volume. */
        const wantAll = isAdmin && body["all"] === true;
        let listed = await listSheets(filter);
        if (!wantAll) listed = listed.filter((s) => s["instructorUid"] === uid);
        return json({ sheets: listed, canShowAll: isAdmin });
      }

      case "sheet": {
        const sheet = await getSheet(body["id"] as string);
        if (!sheet) return json({ error: "Sheet not found" }, 404);
        if (sheet.data["uid"] !== uid && !isInstructor) {
          return json({ error: "Not your sheet" }, 403);
        }
        /* Flatten Firestore Timestamps for JSON (same as serializeSheet). */
        const flat: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(sheet.data)) {
          const t = v as { toDate?: () => Date } | null;
          flat[k] = t && typeof t === "object" && typeof t.toDate === "function" ? t.toDate().toISOString() : v;
        }
        return json({ sheet: { id: sheet.id, ...flat } });
      }

      case "review": {
        if (!isInstructor) return json({ error: "Instructors only" }, 403);
        const id = body["id"] as string;
        const sheet = await getSheet(id);
        if (!sheet) return json({ error: "Sheet not found" }, 404);
        await reviewSheet(id, uid, name, (body["notes"] as string) ?? "");
        return json({ ok: true });
      }

      case "solo_sign": {
        /* Only instructor-claim holders sign (plan §13.4); must be the sheet's
           chosen instructor, or an admin who is also an instructor. */
        if (!claims.instructor) return json({ error: "Only instructors can sign solos" }, 403);
        const err = check([validCert(body["cert"]), validCertExp(body["certExp"])]);
        if (err) return err;
        if (body["attest"] !== true) return json({ error: "Attestation required" }, 400);
        const id = body["id"] as string;
        const sheet = await getSheet(id);
        if (!sheet) return json({ error: "Sheet not found" }, 404);
        if (sheet.data["instructorUid"] !== uid && !isAdmin) {
          return json({ error: "This student picked a different instructor" }, 403);
        }
        try {
          await soloSign(id, uid, name, body["cert"] as string, body["certExp"] as string);
        } catch (e) {
          return json({ error: (e as Error).message }, 409);
        }
        return json({ ok: true });
      }

      case "last_solo": {
        if (!claims.instructor) return json({ error: "Instructors only" }, 403);
        return json({ last: await lastSoloFor(uid) });
      }

      case "delete": {
        if (!isAdmin) return json({ error: "Admins only" }, 403);
        const id = body["id"] as string;
        await deleteSheet(id, uid, name);
        return json({ ok: true });
      }

      case "save_fleet": {
        if (!isInstructor) return json({ error: "Instructors only" }, 403);
        const tail = body["tail"] as string;
        const err = check([validTail(tail)]);
        if (err) return err;
        const num = (k: string) => Number(body[k]);
        if (![num("bewW"), num("bewArm"), num("maxW"), num("utilW")].every((n) => Number.isFinite(n) && n > 0)) {
          return json({ error: "Fleet numbers required" }, 400);
        }
        await saveFleet(
          {
            tail,
            bewW: num("bewW"),
            bewArm: num("bewArm"),
            maxW: num("maxW"),
            utilW: num("utilW"),
            insp: (body["insp"] as Record<string, unknown>) ?? {},
          },
          uid,
          name,
        );
        return json({ ok: true });
      }

      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (error) {
    console.error(
      `prelesson ${action} failed:`,
      error instanceof Error ? error.stack : JSON.stringify(error),
    );
    return json({ error: "Something went wrong" }, 500);
  }
};
