"use client";

import { Button } from "@/components/ui-dark/button";

/** "You were busy with something": go on, or start again. */
export function OldDraft({ text, onContinue, onDrop }: { text: string; onContinue: () => void; onDrop: () => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.07] px-4 py-3 text-sm text-slate-200 light:text-slate-700">
      <p>{text}</p>
      <div className="flex gap-2">
        <Button type="button" onClick={onContinue}>
          Continue
        </Button>
        <Button type="button" variant="ghost" onClick={onDrop}>
          Start again
        </Button>
      </div>
    </div>
  );
}
