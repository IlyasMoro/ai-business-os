import { reportBrowserError } from "@/components/layout/report-error";

/* Errors outside of a page's own error screen: a button that throws, a
   promise nobody waited for. Extensions of the visitor's browser are not ours. */
const sent = new Set<string>();
function tell(error: unknown) {
  if (!(error instanceof Error) || /-extension:\/\//.test(error.stack ?? "") || sent.has(error.message) || sent.size > 10) return;
  sent.add(error.message);
  reportBrowserError(error);
}
window.addEventListener("error", (e) => tell(e.error));
window.addEventListener("unhandledrejection", (e) => tell(e.reason));
