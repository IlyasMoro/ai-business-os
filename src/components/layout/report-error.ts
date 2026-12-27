/** Tells AIBOS that a page broke in this browser. */
export function reportBrowserError(error: { message?: string; stack?: string; digest?: string }) {
  try {
    const body = JSON.stringify({ message: error.message, stack: error.stack?.slice(0, 4000), digest: error.digest, path: location.pathname });
    navigator.sendBeacon?.("/api/errors", body);
  } catch {
    // Never make it worse.
  }
}
