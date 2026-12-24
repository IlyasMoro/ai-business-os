"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Microphone } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/* Speak a question instead of typing it. The browser turns the speech into
   text (Chrome, Edge and Safari can; elsewhere there is no button). The text
   lands in the box to read first: nothing is sent by itself. */

type Recognition = {
  lang: string;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type Maker = new () => Recognition;
const maker = () => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const never = () => () => {};

export function VoiceButton({ onText, onDone, disabled }: { onText: (text: string) => void; onDone: () => void; disabled: boolean }) {
  const can = useSyncExternalStore(never, () => Boolean(maker()), () => false);
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef<Recognition | null>(null);
  useEffect(() => () => live.current?.abort(), []);
  if (!can) return null;

  const toggle = () => {
    if (on) return live.current?.stop();
    const r = new (maker()!)();
    r.lang = "en-ZA";
    r.interimResults = true;
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(""));
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      setProblem(e.error === "not-allowed" ? "Allow the microphone in your browser to speak." : e.error === "no-speech" ? "I didn't hear anything. Try again." : "Speaking isn't available right now. Please type instead.");
    };
    r.onend = () => {
      setOn(false);
      onDone();
    };
    live.current = r;
    setProblem(null);
    try {
      r.start();
      setOn(true);
    } catch {
      setProblem("Speaking isn't available right now. Please type instead.");
    }
  };

  return (
    <>
      <span role="status" className="text-xs text-slate-400 light:text-slate-600">
        {on ? "Listening..." : problem}
      </span>
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-pressed={on}
        aria-label={on ? "Stop listening" : "Speak your question"}
        title={on ? "Stop listening" : "Speak your question. Your browser turns it into text."}
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-40",
          on ? "bg-red-500/20 text-red-300 light:text-red-600" : "text-slate-300 hover:bg-white/10 hover:text-white light:text-slate-600 light:hover:bg-slate-900/5 light:hover:text-slate-900"
        )}
      >
        <Microphone className="h-5 w-5" />
      </button>
    </>
  );
}
