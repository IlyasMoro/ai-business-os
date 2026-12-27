/* What a browser may do on an AIBOS page. The proxy sends these rules with
   every page; next.config.ts adds the simpler ones to everything else. */

/** The one script written in the root layout (it sets light or dark before
 * the first paint), by its fingerprint. csp.test.ts checks it still fits. */
export const THEME_SCRIPT_HASH = "sha256-rPxSA+NEaguwEaeOZm4N6BR28fOwEDqPVw3jXSB8GX4=";

/** The company's own website shows its lead form inside a frame. */
export const mayBeFramed = (path: string) => path.startsWith("/f/");

/** Where a form may lead: here, and the sign in and payment pages. */
const FORMS = "'self' https://checkout.stripe.com https://billing.stripe.com https://accounts.google.com https://login.microsoftonline.com";

/**
 * With a nonce only scripts this server wrote for this one answer run, so
 * text a customer sneaks into a name or a note can never act as a program.
 * Public pages are made ahead and can't carry one.
 */
export function contentRules(path: string, nonce: string | null, dev = false): string {
  const scripts = nonce ? `'self' 'nonce-${nonce}' '${THEME_SCRIPT_HASH}' 'strict-dynamic'` : "'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${scripts}${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action ${FORMS}`,
    `frame-ancestors ${mayBeFramed(path) ? "*" : "'none'"}`,
  ].join("; ");
}
