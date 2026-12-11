/* Hand-rolled validation (per plan: no new heavy deps). Each validator
   returns an error message or null. */

const TAIL_RE = /^N[0-9A-Z]{1,5}$/;
const CERT_RE = /^\d{6,9}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXP_RE = /^(0[1-9]|1[0-2])\/(\d{4})$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const MAX_BODY = 300_000;
const MAX_SIGNATURE = 200 * 1024;

export const validBodySize = (raw: string) =>
  raw.length <= MAX_BODY ? null : "Request too large";

export const validTail = (v: unknown): string | null =>
  typeof v === "string" && TAIL_RE.test(v) ? null : "Invalid tail number";

export const validFlightDate = (v: unknown): string | null => {
  if (typeof v !== "string" || !DATE_RE.test(v)) return "Invalid flight date";
  const t = Date.parse(`${v}T00:00:00Z`);
  if (Number.isNaN(t)) return "Invalid flight date";
  const now = Date.now();
  const min = now - 7 * 86_400_000;
  const max = now + 60 * 86_400_000;
  return t >= min && t <= max ? null : "Flight date must be within -7/+60 days";
};

export const validCert = (v: unknown): string | null =>
  typeof v === "string" && CERT_RE.test(v) ? null : "Certificate number must be 6-9 digits";

export const validCertExp = (v: unknown): string | null => {
  if (typeof v !== "string" || !EXP_RE.test(v)) return "Expiry must be MM/YYYY";
  const [, mm, yyyy] = v.match(EXP_RE)!;
  const exp = Number(yyyy) * 12 + Number(mm); /* month after expiry month is past */
  const now = new Date();
  const cur = now.getFullYear() * 12 + (now.getMonth() + 1);
  return exp >= cur ? null : "Certificate is expired";
};

export const validSignature = (v: unknown): string | null => {
  if (v == null || v === "") return null; /* signature optional */
  if (typeof v !== "string" || !v.startsWith("data:image/png;base64,")) {
    return "Signature must be a PNG image";
  }
  const b64 = v.slice("data:image/png;base64,".length);
  if ((b64.length * 3) / 4 > MAX_SIGNATURE) return "Signature too large (max 200 KB)";
  const head = Buffer.from(b64.slice(0, 16), "base64");
  return head.subarray(0, 4).equals(PNG_MAGIC) ? null : "Signature must be a PNG image";
};

export const validInstructorPayload = (v: unknown): string | null => {
  if (typeof v !== "object" || v === null || typeof (v as { uid?: unknown }).uid !== "string") {
    return "Pick an instructor";
  }
  return null;
};
