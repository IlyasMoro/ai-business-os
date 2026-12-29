"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useOptimistic, useRef, useState } from "react";
import { ArrowUp, Check, MapPin, X } from "@/components/ui/icons";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { cn } from "@/lib/utils";
import { Badge, type Tone } from "@/components/ui-dark/badge";
import { Button } from "@/components/ui-dark/button";
import { Markdown } from "./markdown";
import { Welcome } from "./copilot-welcome";
import { VoiceButton } from "./voice-button";
import type { ActionView } from "@/lib/ai-action-view";
import type { Brief } from "@/lib/copilot-brief";
import { sendChatMessage, approveAiAction, rejectAiAction } from "@/lib/actions/assistant";
import type { ChatMessageFormState } from "@/lib/validation/assistant";

type ActionStatus = "PENDING" | "APPROVED" | "EXECUTED" | "REJECTED" | "FAILED";

export type CopilotAction = ActionView;

export type CopilotMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  actions: CopilotAction[];
};

const statusTone: Record<ActionStatus, Tone> = {
  PENDING: "yellow",
  APPROVED: "green",
  EXECUTED: "green",
  REJECTED: "red",
  FAILED: "red",
};

const statusLabel: Record<ActionStatus, string> = {
  PENDING: "Waiting for approval",
  APPROVED: "Approved",
  EXECUTED: "Done",
  REJECTED: "Rejected",
  FAILED: "Failed",
};

const MAX_LENGTH = 4000;

/** Given by the side panel, which talks to /api/copilot instead of using
 * server actions, and offers questions for the page behind it. */
export type PanelMode = {
  send: (content: string) => Promise<ChatMessageFormState>;
  decide: (actionId: string, choice: "approve" | "reject") => Promise<void>;
  prompts: string[];
  /** A question typed in the search, to send as soon as the chat is ready. */
  ask: string | null;
  onAsked: () => void;
};

export function CopilotChat({
  messages,
  canDecide,
  companyName,
  panel,
  brief = null,
  firstName,
  scope,
}: {
  messages: CopilotMessage[];
  canDecide: boolean;
  companyName: string;
  panel?: PanelMode;
  /** What is waiting today, shown before the first question. */
  brief?: Brief | null;
  firstName?: string;
  /** The branch answers cover, or "All branches". Left out with one branch. */
  scope?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Show the user's message the moment it is sent; the server round trip
  // (which includes the AI call) replaces it with the saved one.
  const [optimisticMessages, addOptimistic] = useOptimistic(
    messages,
    (current, content: string) => [
      ...current,
      { id: `pending-${current.length}`, role: "USER" as const, content, actions: [] },
    ]
  );

  const [state, sendAction, pending] = useActionState(
    async (prev: ChatMessageFormState, formData: FormData) => {
      const content = String(formData.get("content") ?? "");
      addOptimistic(content);
      const result = await (panel ? panel.send(content) : sendChatMessage(prev, formData));
      // Sending failed (validation or rate limit): give the text back.
      if (result && inputRef.current && !inputRef.current.value) {
        inputRef.current.value = content;
        resizeInput();
      }
      return result;
    },
    undefined
  );

  const visible = optimisticMessages.filter((m) => m.role === "USER" || m.content.trim() !== "");
  const opening = !panel && visible.length === 0;

  useEffect(() => {
    // Before the first question the page starts at its top.
    if (visible.length === 0) return;
    bottomRef.current?.scrollIntoView({ block: "end", behavior: visible.length > 1 ? "smooth" : "auto" });
  }, [visible.length, pending]);

  // Opening the panel means you want to ask something. Not on a phone,
  // where the keyboard would cover the suggested questions.
  const inPanel = Boolean(panel);
  useEffect(() => {
    if ((inPanel || opening) && window.matchMedia("(hover: hover) and (pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
  }, [inPanel, opening]);

  function resizeInput() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  function submit(content: string) {
    const trimmed = content.trim();
    if (!trimmed || pending) return;
    const formData = new FormData();
    formData.set("content", trimmed);
    if (inputRef.current) {
      inputRef.current.value = "";
      resizeInput();
    }
    startTransition(() => sendAction(formData));
  }

  const ask = panel?.ask ?? null;
  const onAsked = panel?.onAsked;
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });
  useEffect(() => {
    if (!ask) return;
    onAsked?.();
    submitRef.current(ask);
    // Once per question; the callbacks are new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  // One box, two places: in the middle before the first question, with room
  // to write, then docked at the bottom under the conversation.
  const composer = (large: boolean) => (
    <form
      ref={formRef}
      className="mx-auto w-full max-w-3xl"
      onSubmit={(e) => {
        e.preventDefault();
        submit(inputRef.current?.value ?? "");
      }}
    >
      <div
        className={cn(
          "border border-white/[0.12] bg-white/[0.05] transition-[border-color,box-shadow] focus-within:border-cyan-400/60 focus-within:shadow-[0_0_0_3px_rgb(59_130_246/0.18)] light:border-slate-300 light:bg-white",
          large ? "rounded-3xl p-3 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.8)] light:shadow-[0_24px_50px_-30px_rgb(15_23_42/0.35)]" : "flex items-end gap-2 rounded-2xl p-2"
        )}
      >
        <textarea
          ref={inputRef}
          name="content"
          rows={large ? 2 : 1}
          maxLength={MAX_LENGTH}
          placeholder={panel ? "Ask about this page..." : large ? "Ask anything about your business" : "Ask a follow up"}
          aria-label="Ask AIBOS"
          onInput={resizeInput}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          className={cn(
            "max-h-[200px] resize-none bg-transparent text-slate-50 outline-none placeholder:text-slate-500 light:text-slate-900 light:placeholder:text-slate-500",
            large ? "block w-full px-2.5 pt-1.5 text-lg leading-relaxed" : "min-h-9 flex-1 px-2 py-1.5 text-sm"
          )}
        />
        <div className={cn("flex items-center gap-2", large && "mt-1")}>
          {large && scope && (
            <span className="flex min-w-0 items-center gap-1.5 px-2 text-sm text-slate-400 light:text-slate-600" title="Answers cover this. Change it with the branch picker at the top.">
              <MapPin className="h-4 w-4 shrink-0" />
              <span className="truncate">{scope}</span>
            </span>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            <VoiceButton
              disabled={pending}
              onText={(text) => {
                const el = inputRef.current;
                if (!el) return;
                el.value = text.slice(0, MAX_LENGTH);
                resizeInput();
              }}
              onDone={() => inputRef.current?.focus()}
            />
            <button
              type="submit"
              disabled={pending}
              aria-label="Send message"
              className={cn(
                "flex shrink-0 items-center justify-center rounded-full bg-cyan-400 text-[#0a1428] transition-colors hover:bg-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1322] disabled:cursor-not-allowed disabled:opacity-40",
                large ? "h-10 w-10" : "h-9 w-9"
              )}
            >
              <ArrowUp className={large ? "h-5 w-5" : "h-4 w-4"} />
            </button>
          </span>
        </div>
      </div>
      {(state?.errors?.content || state?.message) && <p className="mt-2 text-sm text-red-400 light:text-red-600">{state?.errors?.content?.[0] ?? state?.message}</p>}
      {!large && <p className="mt-2 text-center text-xs text-slate-500">The assistant can make mistakes, and every change it proposes waits for approval.</p>}
    </form>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn("min-h-0 flex-1 overflow-y-auto px-4", !panel && "sm:px-6")}>
        <div className={cn("mx-auto flex flex-col", opening ? "min-h-full max-w-4xl" : "max-w-3xl gap-6 py-6")}>
          {visible.length === 0 ? (
            panel ? (
              <PanelWelcome prompts={panel.prompts} onPick={submit} disabled={pending} />
            ) : (
              <Welcome companyName={companyName} firstName={firstName} brief={brief} onPick={submit} disabled={pending}>
                {composer(true)}
              </Welcome>
            )
          ) : (
            visible.map((message) =>
              message.role === "USER" ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md border border-blue-400/25 bg-blue-500/15 px-4 py-2.5 text-sm text-slate-50 light:border-blue-600/20 light:bg-blue-600/10 light:text-slate-900">
                    {message.content}
                  </div>
                </div>
              ) : (
                <AssistantMessage key={message.id} message={message} canDecide={canDecide} decide={panel?.decide} />
              )
            )
          )}
          {pending && <TypingIndicator />}
          {panel && !pending && visible.length > 0 && <Prompts prompts={panel.prompts} onPick={submit} />}
          <div ref={bottomRef} />
        </div>
      </div>

      {!opening && (
        <div className="border-t border-white/[0.06] px-4 pb-4 pt-3 light:border-slate-900/[0.06]">{composer(false)}</div>
      )}
    </div>
  );
}

function Avatar() {
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-400/25 bg-[#0b1220] light:border-blue-600/20 light:bg-white">
      <CopilotMark className="h-6 w-6" />
    </div>
  );
}

function AssistantMessage({ message, canDecide, decide }: { message: CopilotMessage; canDecide: boolean; decide?: PanelMode["decide"] }) {
  return (
    <div className="flex gap-3">
      <Avatar />
      <div className="min-w-0 flex-1 pt-1 text-sm text-slate-200 light:text-slate-800">
        <Markdown>{message.content}</Markdown>
        {message.actions.length > 0 && (
          <div className="mt-3 space-y-2">
            {message.actions.map((action) => (
              <ActionCard key={action.id} action={action} canDecide={canDecide} decide={decide} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ActionCard({ action, canDecide, decide }: { action: CopilotAction; canDecide: boolean; decide?: PanelMode["decide"] }) {
  const isPending = action.status === "PENDING";
  const [failed, setFailed] = useState(false);
  // A form action, so the buttons wait while it is being saved.
  const act = (choice: "approve" | "reject") =>
    decide
      ? async () => {
          setFailed(false);
          await decide(action.id, choice).catch(() => setFailed(true));
        }
      : (choice === "approve" ? approveAiAction : rejectAiAction).bind(null, action.id);
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-3",
        !decide && !action.lines && "sm:flex-row sm:items-center sm:justify-between",
        isPending
          ? "border-amber-500/30 bg-amber-500/[0.06] light:border-amber-600/30 light:bg-amber-500/[0.08]"
          : "border-white/[0.08] bg-white/[0.03] light:border-slate-200 light:bg-white/60"
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-50 light:text-slate-900">{action.summary}</p>
        <Badge tone={statusTone[action.status]} className="mt-1.5">
          {statusLabel[action.status]}
        </Badge>
        {action.lines && (
          <dl className="mt-3 border-t border-white/10 light:border-slate-300/70">
            {action.lines.map((l, i) => (
              <div key={i} className={cn("flex items-baseline justify-between gap-4 py-2", i === action.lines!.length - 1 ? "border-t border-white/10 text-base font-semibold text-slate-50 light:border-slate-300/70 light:text-slate-900" : "text-sm")}>
                <dt className="min-w-0 break-words">
                  {l.text}
                  {l.note && <span className="block text-xs text-slate-400 light:text-slate-600">{l.note}</span>}
                </dt>
                <dd className="shrink-0 tabular-nums">{l.amount}</dd>
              </div>
            ))}
          </dl>
        )}
        {action.link && (
          <Link href={action.link.href} className="mt-2 inline-block text-sm font-semibold text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
            {action.link.label}
          </Link>
        )}
        {action.error && <p className="mt-1.5 text-sm text-red-400 light:text-red-600">{action.error}</p>}
        {failed && <p role="alert" className="mt-1.5 text-sm text-red-400 light:text-red-600">That could not be saved. Please try again.</p>}
      </div>
      {isPending &&
        (canDecide ? (
          <div className="flex shrink-0 gap-2">
            <form action={act("approve")}>
              <Button type="submit" size="sm" variant="primary">
                <Check className="h-3.5 w-3.5" />
                Approve
              </Button>
            </form>
            <form action={act("reject")}>
              <Button type="submit" size="sm" variant="secondary">
                <X className="h-3.5 w-3.5" />
                Reject
              </Button>
            </form>
          </div>
        ) : (
          <span className="shrink-0 text-xs text-slate-500">An owner or admin needs to approve this.</span>
        ))}
    </div>
  );
}

const promptClass =
  "rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-left text-sm text-slate-200 transition-colors hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-50 light:border-slate-200 light:bg-white light:text-slate-700 light:hover:border-cyan-600/40 light:hover:bg-cyan-500/10 light:hover:text-slate-900";

/** The side panel before the first question: short, no big artwork. */
function PanelWelcome({ prompts, onPick, disabled }: { prompts: string[]; onPick: (prompt: string) => void; disabled: boolean }) {
  return (
    <div className="copilot-rise">
      <p className="text-base font-semibold text-slate-50 light:text-slate-900">What do you need?</p>
      <p className="mt-1 text-sm text-slate-400 light:text-slate-500">I can see which page you have open. I always ask before changing anything.</p>
      <div className="mt-5 flex flex-col gap-2">
        {prompts.map((prompt) => (
          <button key={prompt} type="button" disabled={disabled} onClick={() => onPick(prompt)} className={promptClass}>
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Under the conversation: questions for the page now open. */
function Prompts({ prompts, onPick }: { prompts: string[]; onPick: (prompt: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {prompts.slice(0, 2).map((prompt) => (
        <button key={prompt} type="button" onClick={() => onPick(prompt)} className={cn(promptClass, "py-1.5 text-[13px]")}>
          {prompt}
        </button>
      ))}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3" role="status" aria-label="The assistant is thinking">
      <Avatar />
      <div className="flex items-center gap-1 pt-3">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 motion-reduce:animate-none light:bg-slate-500"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

