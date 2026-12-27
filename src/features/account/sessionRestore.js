import { createApiClient } from "@/core/api";
import { reportStorageEvent } from "@/core/storageReport";
import { completeLogin } from "./completeLogin";
import { isSignedOut } from "./signedOutMark";

// The splash waits for this answer, so it is short: without it the person simply signs in as before.
const TIMEOUT_MS = 8000;

// The device has no sign-in: a first visit, or the browser wiped the app's storage. The server's cookie
// survives the wipe and tells which (docs/storage-resilience-plan.md). true = signed in, on the home screen.
export async function restoreSession() {
  const client = createApiClient({ timeoutMs: TIMEOUT_MS });
  if (isSignedOut()) {
    client.post("/auth/logout").catch(() => {}); // the sign-out itself may have happened offline
    return false;
  }
  let session;
  try { session = await client.post("/auth/restore"); } catch { return false; }
  if (!session?.token || !session.account) return false;
  try {
    await completeLogin(session, { restored: true });
  } catch (error) {
    reportStorageEvent("wiped", { ok: false });
    throw error;
  }
  reportStorageEvent("wiped", { ok: true });
  return true;
}
