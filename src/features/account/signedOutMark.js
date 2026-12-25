// "The adult signed out on this device." Signing out offline cannot reach the server, whose cookie would
// otherwise sign the device back in on the next start (sessionRestore.js). Stays until the next sign-in.
const KEY = "signedOut";

export function markSignedOut() {
  try { localStorage.setItem(KEY, "1"); } catch { /* storage unavailable */ }
}

export function clearSignedOut() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

export function isSignedOut() {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
