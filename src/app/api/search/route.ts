import { NextResponse } from "next/server";
import { verifySession } from "@/lib/dal";
import { searchRecords } from "@/lib/search";

/** Records for the Ctrl K search. A route, not a server action: actions run
 * one after another, so fast typing would wait for every earlier letter. */
export async function GET(request: Request) {
  const session = await verifySession();
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return NextResponse.json(await searchRecords(session, q), { headers: { "Cache-Control": "no-store" } });
}
