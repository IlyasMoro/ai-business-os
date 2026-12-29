import { verifySession, hasRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { Button } from "@/components/ui-dark/button";
import { CopilotChat, type CopilotMessage } from "@/components/assistant/copilot-chat";
import { clearChatHistory, approveAiAction, rejectAiAction } from "@/lib/actions/assistant";
import { AI_ACTION_FIELDS, toActionView } from "@/lib/ai-action-view";
import { getBranchContext } from "@/lib/branches";
import { getCopilotBrief } from "@/lib/copilot-brief";
import { canOpenModule } from "@/lib/role-access";
import { CopilotMark } from "@/components/brand/copilot-mark";

export const metadata = { title: "AIBOS Assistant" };

export default async function AssistantPage() {
  const session = await verifySession();
  const canDecide = hasRole(session, ["OWNER", "ADMIN"]);

  const [messages, pendingActions, company, user] = await Promise.all([
    db.aiChatMessage.findMany({
      where: { companyId: session.companyId, userId: session.userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        role: true,
        content: true,
        aiActions: { select: AI_ACTION_FIELDS, orderBy: { createdAt: "asc" } },
      },
    }),
    db.aiAction.findMany({
      where: { companyId: session.companyId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      select: { id: true, summary: true, chatMessageId: true },
    }),
    db.company.findUnique({ where: { id: session.companyId }, select: { name: true } }),
    db.user.findUnique({ where: { id: session.userId }, select: { name: true } }),
  ]);

  // Before the first question, what is waiting today (lib/copilot-brief.ts).
  const { viewBranch, branches } = await getBranchContext();
  const brief = messages.length === 0 ? await getCopilotBrief(session.companyId, viewBranch?.id ?? null, (key) => canOpenModule(session, key)) : null;

  const chatMessages: CopilotMessage[] = messages.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    actions: m.aiActions.map(toActionView),
  }));

  // Actions are company wide but chats are per user, so an action another
  // teammate's chat proposed never appears inline here. List those (and any
  // not tied to a chat) up top so owners and admins can still decide on them.
  const ownMessageIds = new Set(messages.map((m) => m.id));
  const otherPending = pendingActions.filter((a) => !a.chatMessageId || !ownMessageIds.has(a.chatMessageId));

  return (
    <div className="full-bleed -m-4 flex h-[calc(100dvh-8.25rem-env(safe-area-inset-bottom))] flex-col sm:-m-6 sm:h-[calc(100dvh-4rem)]">
      {/* Before the first question the page opens with the box in the middle, and needs no bar. */}
      {(chatMessages.length > 0 || otherPending.length > 0) && (
      <div className="border-b border-white/[0.06] px-4 py-3 light:border-slate-900/[0.06] sm:px-6">
        <div className="mx-auto flex flex-wrap max-w-3xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* The AIBOS logo's centre point: the assistant every department feeds. */}
            <CopilotMark className="h-8 w-8" />
            <div>
              <h1 className="text-xl font-semibold text-slate-50 light:text-slate-900">AIBOS Assistant</h1>
            </div>
          </div>
          {chatMessages.length > 0 && (
            <DeleteButton action={clearChatHistory} confirmMessage="Clear the conversation?" label="Clear chat" />
          )}
        </div>

        {canDecide && otherPending.length > 0 && (
          <div className="mx-auto mt-4 max-w-3xl rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 light:border-amber-600/30 light:bg-amber-500/[0.08]">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300 light:text-amber-700">
              Waiting for approval from your team&apos;s chats ({otherPending.length})
            </p>
            <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
              {otherPending.map((action) => (
                <li key={action.id} className="flex items-center justify-between gap-3">
                  <p className="text-sm text-slate-50 light:text-slate-900">{action.summary}</p>
                  <div className="flex shrink-0 gap-2">
                    <form action={approveAiAction.bind(null, action.id)}>
                      <Button type="submit" size="sm" variant="primary">
                        Approve
                      </Button>
                    </form>
                    <form action={rejectAiAction.bind(null, action.id)}>
                      <Button type="submit" size="sm" variant="secondary">
                        Reject
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      )}

      <CopilotChat messages={chatMessages} canDecide={canDecide} companyName={company?.name ?? "your business"} brief={brief} firstName={user?.name.trim().split(" ")[0]} scope={branches.length > 1 ? (viewBranch?.name ?? "All branches") : undefined} />
    </div>
  );
}
