import "server-only";
import { headers } from "next/headers";

/** The address for links in emails. The configured one first: the address a
 * request claims to be for is chosen by whoever sent it, and a password
 * link must never lead to somebody else's site. */
export async function appOrigin() {
  const fixed = process.env.APP_BASE_URL?.replace(/\/+$/, "");
  if (fixed) return fixed;
  const host = (await headers()).get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https"}://${host}`;
}
