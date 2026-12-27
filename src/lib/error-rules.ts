/* What an error looks like in the alarm. Pure. Personal details in the text
   are blanked: the alarm says what broke, never whose data it was. */

import { createHash } from "node:crypto";

/** Emails, long numbers, tokens and quoted values out of a message. */
export function cleanMessage(raw: string): string {
  return raw
    .replace(/\u001b\[[0-9;]*m/g, "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "(email)")
    .replace(/(postgres(?:ql)?|https?):\/\/\S+/gi, "(address)")
    .replace(/\b(?=[a-z_-]*\d)[a-z0-9_-]{20,}\b/gi, "(id)")
    .replace(/\d{5,}/g, "(number)")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}

/** "/dashboard/invoicing/cmy1…" and the next invoice are one place. */
export const cleanPlace = (path: string) =>
  (path.split(/[?#]/)[0].replace(/\/(?=[\w-]*\d)[\w-]{12,}(?=\/|$)/g, "/[id]").replace(/^\/([dqu]|reset-password|invite)\/[^/]+/, "/$1/[id]") || "/").slice(0, 200);

/** The top of the stack: enough to find the line, without the arguments. */
export const cleanStack = (stack: string | undefined) => (stack ? stack.split("\n").filter((l) => /^\s*at /.test(l)).slice(0, 8).map((l) => l.trim().slice(0, 200)).join("\n") || null : null);

export const fingerprint = (source: string, place: string, message: string) => createHash("sha256").update(`${source}|${place}|${message.replace(/\d+/g, "#")}`).digest("hex").slice(0, 32);

/** Things that are no fault of AIBOS: Next's own redirects, a tab that was
 * closed, a browser that lost its connection or runs an old page. */
export function isNoise(e: { message?: string; digest?: string; name?: string }): boolean {
  const text = `${e.name ?? ""} ${e.message ?? ""}`;
  return /^NEXT_|DYNAMIC_SERVER_USAGE/.test(e.digest ?? "") || /AbortError|ResponseAborted|aborted|ECONNRESET|Failed to fetch|Load failed|NetworkError|ChunkLoadError|Loading chunk|Failed to find Server Action|ResizeObserver|Connection closed/i.test(text);
}
