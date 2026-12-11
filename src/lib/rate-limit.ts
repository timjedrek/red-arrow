import { createHash } from "node:crypto";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { app } from "../firebase/server";

/* Fixed-window Firestore counter, same pattern as prelesson checkRate.
   Key is hashed so raw IPs/emails never land in doc IDs. Honey: fixed
   window allows ~2x burst across the boundary; fine for auth throttling. */
export const checkRateLimit = async (
  key: string,
  limit = 10,
  windowMs = 3_600_000,
): Promise<boolean> => {
  const id = createHash("sha256").update(key).digest("hex");
  const ref = getFirestore(app).doc(`rate_limits/${id}`);
  return getFirestore(app).runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    if (!snap.exists) {
      tx.set(ref, { windowStart: Timestamp.fromMillis(now), count: 1 });
      return true;
    }
    const data = snap.data()!;
    const ws = (data["windowStart"] as Timestamp | undefined)?.toMillis?.() ?? 0;
    if (now - ws > windowMs) {
      tx.set(ref, { windowStart: Timestamp.fromMillis(now), count: 1 });
      return true;
    }
    if ((data["count"] as number) >= limit) return false;
    tx.update(ref, { count: (data["count"] as number) + 1 });
    return true;
  });
};
