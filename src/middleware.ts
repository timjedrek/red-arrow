import { defineMiddleware } from "astro:middleware";

/* Mirrors hosting.headers in firebase.json for SSR/API responses, which
   Firebase Hosting headers do not reliably cover. Keep the two in sync. */
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://cdn.jotfor.ms https://www.google-analytics.com https://static.elfsight.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.google-analytics.com https://region1.google-analytics.com https://core.service.elfsight.com",
  "frame-src 'self' https://form.jotform.com https://www.google.com https://maps.google.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join("; ");

const PERMISSIONS_POLICY =
  "camera=(), geolocation=(), payment=(), usb=(), microphone=()";
const RECORDER_PERMISSIONS_POLICY =
  "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)";

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const recorder = context.url.pathname.startsWith("/instructor/epoa");

  response.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains",
  );
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set(
    "Referrer-Policy",
    "strict-origin-when-cross-origin",
  );
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  response.headers.set(
    "Permissions-Policy",
    recorder ? RECORDER_PERMISSIONS_POLICY : PERMISSIONS_POLICY,
  );
  response.headers.set(
    "Content-Security-Policy-Report-Only",
    CSP_REPORT_ONLY,
  );
  if (recorder) response.headers.set("Cache-Control", "no-cache");
  return response;
});
