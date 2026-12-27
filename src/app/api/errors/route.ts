import { reportError } from "@/lib/error-alarm";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getSessionPayload } from "@/lib/session";

/** Errors that happened in someone's browser. Anyone can send here, so it is
 * short, limited per visitor, and only ever read as text by the operator. */
export async function POST(request: Request) {
  const done = new Response(null, { status: 204 });
  if (!(await checkRateLimit(`errors:${await getClientIp()}`, { max: 20, windowMs: 60 * 60 * 1000 }))) return done;
  const raw = (await request.text()).slice(0, 8000);
  let body: { message?: unknown; stack?: unknown; path?: unknown; digest?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return done;
  }
  // With a digest it broke on the server, where it was already kept with more detail.
  if (typeof body?.message !== "string" || !body.message || body.digest) return done;
  const error = Object.assign(new Error(body.message), { stack: typeof body.stack === "string" ? body.stack : undefined });
  const session = await getSessionPayload().catch(() => null);
  await reportError("browser", error, { place: typeof body.path === "string" ? body.path : "/", companyId: session?.companyId });
  return done;
}
