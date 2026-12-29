import { NextResponse } from "next/server";
import * as z from "zod";
import { approveAiAction, rejectAiAction, sendChatMessage } from "@/lib/actions/assistant";
import { AI_ACTION_FIELDS, toActionView } from "@/lib/ai-action-view";
import { hasRole, requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { checkSubscriptionAccess } from "@/lib/subscription-access";

/* The side panel's chat (components/assistant/copilot-panel.tsx). It is an
   API route rather than a server action because the panel opens on every
   page: an action answers for the page it is sent from, so someone who may
   only view invoices could not ask a question there. Here only the assistant's
   own access counts. */

type Session = Exclude<Awaited<ReturnType<typeof requireModuleApi>>, Response>;

async function open(): Promise<Session | Response> {
  const session = await requireModuleApi("assistant");
  if (session instanceof Response) return session;
  if ((await checkSubscriptionAccess(session.companyId)).blocked) return new Response("Your plan needs attention first.", { status: 402 });
  return session;
}

/** The latest messages; the full page shows the whole conversation. */
async function conversation(session: Session) {
  const rows = await db.aiChatMessage.findMany({
    where: { companyId: session.companyId, userId: session.userId },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { id: true, role: true, content: true, aiActions: { select: AI_ACTION_FIELDS, orderBy: { createdAt: "asc" } } },
  });
  return {
    canDecide: hasRole(session, ["OWNER", "ADMIN"]),
    messages: rows.reverse().map((m) => ({ id: m.id, role: m.role, content: m.content, actions: m.aiActions.map(toActionView) })),
  };
}

const Body = z.union([
  z.object({ content: z.string(), page: z.string().max(200).nullish() }),
  z.object({ decide: z.enum(["approve", "reject"]), actionId: z.string().max(60) }),
]);

export async function GET() {
  const session = await open();
  if (session instanceof Response) return session;
  return NextResponse.json(await conversation(session), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  // JSON only: a form on another website cannot send that without permission.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response("Send JSON.", { status: 415 });
  const session = await open();
  if (session instanceof Response) return session;
  if (session.access && session.access.assistant !== "full") return new Response("Your role can only look at the assistant.", { status: 403 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response("That message could not be read.", { status: 400 });

  if ("decide" in body.data) {
    if (!hasRole(session, ["OWNER", "ADMIN"])) return new Response("An owner or admin needs to approve this.", { status: 403 });
    await (body.data.decide === "approve" ? approveAiAction : rejectAiAction)(body.data.actionId);
    return NextResponse.json(await conversation(session));
  }

  const form = new FormData();
  form.set("content", body.data.content);
  if (body.data.page) form.set("page", body.data.page);
  const failed = await sendChatMessage(undefined, form);
  return NextResponse.json({ ...(await conversation(session)), error: failed?.errors?.content?.[0] ?? failed?.message ?? null });
}
