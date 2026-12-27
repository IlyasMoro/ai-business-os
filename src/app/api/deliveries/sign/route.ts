import { NextResponse } from "next/server";
import { closeAsFailed, closeAsSigned } from "@/lib/delivery-sign";

/** Closes a delivery from the driver's phone. No sign in: the secret token is
 * the permission. Sending the same one twice is harmless. */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 400_000) return NextResponse.json({ error: "Too much at once." }, { status: 413 });
  const form = await request.formData();
  const token = String(form.get("token") ?? "");
  if (token.length < 20) return NextResponse.json({ error: "This link is no longer valid.", closed: true });
  return NextResponse.json(form.get("what") === "failed" ? await closeAsFailed(token, form) : await closeAsSigned(token, form));
}
