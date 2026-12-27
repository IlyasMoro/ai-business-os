import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { reportError, tellAboutErrors } from "@/lib/error-alarm";
import { runAutomations } from "@/lib/automations";

/** Called on a schedule by .github/workflows/automations.yml — nothing
 * inside the app itself or on Railway triggers runAutomations() on a timer,
 * so this route is the only thing that does. Bearer-token authenticated so
 * it can't be triggered by anyone who doesn't hold CRON_SECRET. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }

  const digest = (s: string) => createHash("sha256").update(s).digest();
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runAutomations();
    // An answer that isn't a success makes the job fail, and then GitHub
    // emails you. Each new error does that once.
    const errors = await tellAboutErrors();
    return NextResponse.json({ ...result, ...(errors.length > 0 && { errors }) }, { status: errors.length > 0 ? 500 : 200 });
  } catch (err) {
    console.error("[automations] cron run failed:", err);
    await reportError("background", err, { place: "Automations" });
    return NextResponse.json({ error: "The automations did not finish." }, { status: 500 });
  }
}
