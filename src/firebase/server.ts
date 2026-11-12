import type { ServiceAccount } from "firebase-admin";
import { initializeApp, cert, getApps } from "firebase-admin/app";

const activeApps = getApps();

const fbProjectId = import.meta.env.FB_PROJECT_ID;
const fbEmail = import.meta.env.FB_CLIENT_EMAIL;
const fbKey = import.meta.env.FB_PRIVATE_KEY;

/* FB_* service account when provided (local dev with .env); otherwise
   Application Default Credentials (function metadata server in prod). */
const credential =
  fbProjectId && fbEmail && fbKey
    ? cert({
        type: "service_account",
        project_id: fbProjectId,
        private_key_id: import.meta.env.FB_PRIVATE_KEY_ID,
        private_key: fbKey.replace(/\\n/g, "\n"),
        client_email: fbEmail,
        client_id: import.meta.env.FB_CLIENT_ID,
        auth_uri: import.meta.env.FB_AUTH_URI,
        token_uri: import.meta.env.FB_TOKEN_URI,
        auth_provider_x509_cert_url: import.meta.env.FB_AUTH_CERT_URL,
        client_x509_cert_url: import.meta.env.FB_CLIENT_CERT_URL,
      } as ServiceAccount)
    : undefined;

export const app =
  activeApps.length === 0
    ? credential
      ? initializeApp({ credential })
      : initializeApp()
    : activeApps[0];
