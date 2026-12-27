"use client";

import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Maximize2, X } from "@/components/ui/icons";
import { CopilotMark } from "@/components/brand/copilot-mark";
import type { ChatMessageFormState } from "@/lib/validation/assistant";
import { CopilotChat, type CopilotMessage } from "./copilot-chat";
import { promptsFor } from "./copilot-prompts";

/** Opens or closes the panel from anywhere: the top bar, the phone bar, Ctrl J. */
export const TOGGLE_COPILOT_EVENT = "aibos:toggle-copilot";
/** Opens the panel and asks straight away: window event with the question. */
export const ASK_COPILOT_EVENT = "aibos:ask-copilot";
const COPILOT_PAGE = "/dashboard/assistant";
const noSubscribe = () => () => {};
/** Just longer than the closing movement in globals.css (.copilot-shell). */
const CLOSE_MS = 260;

/* Whether the panel is open, for the star in the top bar. */
let shown = false;
const watchers = new Set<() => void>();
const watchShown = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};
function tellShown(next: boolean) {
  if (shown === next) return;
  shown = next;
  watchers.forEach((w) => w());
}

type Conversation = { messages: CopilotMessage[]; canDecide: boolean; error?: string | null };

async function call(body?: object): Promise<Conversation> {
  const res = await fetch("/api/copilot", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  // Signed out elsewhere: the answer is the sign in page, not JSON.
  if (res.redirected) throw new Error("You have been signed out. Reload the page to sign in again.");
  if (!res.ok) throw new Error(res.status < 500 ? await res.text() : "The assistant can't be reached right now. Please try again.");
  return res.json();
}

/* The conversation starts loading when the mouse reaches the star, so it is
   mostly there by the time the panel is. Good for a few seconds only. */
let early: { at: number; result: Promise<Conversation> } | null = null;
function prepare() {
  if (shown || (early && Date.now() - early.at < 8000)) return;
  early = { at: Date.now(), result: call() };
  early.result.catch(() => {});
}
function conversation() {
  const ready = early && Date.now() - early.at < 8000 ? early.result.catch(() => call()) : call();
  early = null;
  return ready;
}

const messageOf = (e: unknown) => (e instanceof Error && !(e instanceof TypeError) ? e.message : "The assistant can't be reached. Check your connection and try again.");

/** The assistant beside your work: it stays open while you move between pages
 * and knows which one you are on. On wide screens it sits next to the page;
 * on smaller ones it slides over it. */
export function CopilotPanel({ companyName }: { companyName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [wanted, setWanted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [chat, setChat] = useState<Conversation | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const cameFrom = useRef<HTMLElement | null>(null);
  // The assistant's own page already is the chat.
  const onCopilotPage = pathname === COPILOT_PAGE;
  const open = wanted && !onCopilotPage;

  const close = useCallback(() => {
    setWanted(false);
    setClosing(true);
    cameFrom.current?.focus?.();
  }, []);

  useEffect(() => {
    tellShown(open);
    return () => tellShown(false);
  }, [open]);

  // It stays for as long as it takes to slide away.
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setClosing(false), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const toggle = () => {
      if (window.location.pathname === COPILOT_PAGE) {
        document.querySelector<HTMLElement>('textarea[name="content"]')?.focus();
        return;
      }
      if (open) return close();
      cameFrom.current = document.activeElement as HTMLElement | null;
      setClosing(false);
      setWanted(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        toggle();
      } else if (e.key === "Escape" && panelRef.current?.contains(document.activeElement)) {
        close();
      }
    };
    const onAsk = (e: Event) => {
      const question = (e as CustomEvent<string>).detail;
      // On the assistant's own page, put it in the box there.
      const box = window.location.pathname === COPILOT_PAGE ? document.querySelector<HTMLTextAreaElement>('textarea[name="content"]') : null;
      if (box) {
        box.value = question;
        box.focus();
        return;
      }
      setAsk(question);
      setClosing(false);
      setWanted(true);
    };
    window.addEventListener(ASK_COPILOT_EVENT, onAsk);
    window.addEventListener(TOGGLE_COPILOT_EVENT, toggle);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(ASK_COPILOT_EVENT, onAsk);
      window.removeEventListener(TOGGLE_COPILOT_EVENT, toggle);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Fetch the conversation each time it opens: it may have moved on elsewhere.
  useEffect(() => {
    if (!open) return;
    let live = true;
    conversation().then(
      (c) => {
        if (!live) return;
        setLoadError(null);
        setChat(c);
      },
      (e) => live && setLoadError(messageOf(e)),
    );
    return () => {
      live = false;
    };
  }, [open]);

  const send = async (content: string): Promise<ChatMessageFormState> => {
    try {
      const next = await call({ content, page: pathname });
      // Together with the end of sending, so the message never shows twice.
      startTransition(() => setChat(next));
      return next.error ? { message: next.error } : undefined;
    } catch (e) {
      return { message: messageOf(e) };
    }
  };

  const decide = async (actionId: string, choice: "approve" | "reject") => {
    setChat(await call({ decide: choice, actionId }));
    // The page behind may show what just changed.
    router.refresh();
  };

  if (!open && (!closing || onCopilotPage)) return null;
  return (
    <div className="copilot-shell min-[1500px]:sticky min-[1500px]:top-0 min-[1500px]:z-20 min-[1500px]:h-screen min-[1500px]:w-[400px] min-[1500px]:shrink-0 min-[1500px]:overflow-clip" data-closing={!open || undefined} inert={!open}>
      <aside
        ref={panelRef}
        aria-label="AIBOS Assistant"
        className="copilot-panel fixed inset-0 z-50 flex flex-col border-l border-white/[0.09] bg-[#080d18] sm:left-auto sm:w-[400px] sm:shadow-2xl min-[1500px]:static min-[1500px]:h-full min-[1500px]:shadow-none light:border-slate-200 light:bg-[#f7f9fc]"
      >
        <header className="flex h-16 shrink-0 items-center gap-2.5 border-b border-white/[0.09] pl-4 pr-2 light:border-slate-200">
          <CopilotMark className="copilot-star h-7 w-7" />
          <h2 className="flex-1 text-base font-semibold text-slate-50 light:text-slate-900">AIBOS Assistant</h2>
          <Link href={COPILOT_PAGE} aria-label="Open the full page" title="Open the full page" className={iconButton}>
            <Maximize2 className="h-4 w-4" />
          </Link>
          <button type="button" onClick={close} aria-label="Close the assistant" title="Close (Ctrl J)" className={iconButton}>
            <X className="h-5 w-5" />
          </button>
        </header>
        {chat ? (
          <CopilotChat messages={chat.messages} canDecide={chat.canDecide} companyName={companyName} panel={{ send, decide, prompts: promptsFor(pathname), ask, onAsked: () => setAsk(null) }} />
        ) : loadError ? (
          <p role="alert" className="p-6 text-sm text-slate-400 light:text-slate-500">
            {loadError}
          </p>
        ) : (
          <div role="status" className="copilot-wait flex flex-col gap-2.5 p-4">
            <span className="sr-only">Opening your conversation...</span>
            {["w-2/5", "w-4/5", "w-full", "w-full"].map((w, i) => (
              <span key={i} aria-hidden className={`animate-pulse rounded-xl bg-white/[0.06] motion-reduce:animate-none light:bg-slate-200/70 ${w} ${i < 2 ? "h-4" : "h-10"}`} />
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}

const iconButton =
  "flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:text-slate-500 light:hover:bg-slate-900/5 light:hover:text-slate-900";

/** The assistant's star in the top bar, on every page but its own. Only the
 * mark: its name is in the label, the tooltip and the menu on the left. On a
 * phone it is in the bar along the bottom. */
export function CopilotButton({ waiting = 0 }: { waiting?: number }) {
  const mac = useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
  const open = useSyncExternalStore(watchShown, () => shown, () => false);
  // On its own page the assistant is already open.
  const pathname = usePathname();
  if (pathname === COPILOT_PAGE) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(TOGGLE_COPILOT_EVENT))}
      onPointerEnter={prepare}
      onFocus={prepare}
      aria-expanded={open}
      aria-label={`Ask AIBOS (Ctrl J)${waiting ? `, ${waiting} waiting for approval` : ""}`}
      className="group relative hidden h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:flex"
    >
      <span aria-hidden className="absolute inset-1 rounded-full bg-cyan-400/40 opacity-0 blur-md transition-opacity duration-200 group-hover:opacity-100 group-aria-expanded:opacity-80 group-focus-visible:opacity-100 light:bg-cyan-500/40" />
      <CopilotMark className="relative h-6 w-6 transition-transform duration-500 ease-out group-hover:scale-110 group-aria-expanded:rotate-90 motion-reduce:transition-none" />
      <span aria-hidden className="pointer-events-none absolute right-0 top-full z-50 mt-1.5 hidden whitespace-nowrap rounded-md border border-white/10 bg-(--pop) px-2.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg group-hover:block group-focus-visible:block light:border-slate-200 light:text-slate-900">
        Ask AIBOS <span className="ml-1 text-slate-400 light:text-slate-500">{mac ? "⌘ J" : "Ctrl J"}</span>
      </span>
      {waiting > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-blue-500 px-1 text-[11px] font-bold leading-none text-white">{waiting > 99 ? "99+" : waiting}</span>
      )}
    </button>
  );
}
