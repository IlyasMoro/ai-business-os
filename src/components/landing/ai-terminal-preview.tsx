import { Check } from "@/components/ui/icons";
import { CopilotMark } from "@/components/brand/copilot-mark";

/* The AI assistant beside its section, as an example. The figures are the
   sample company's, the same as on the dashboard picture (6 overdue
   invoices), and the reminder waits for approval as it does in the app.
   Drawn as text, so it is sharp and readable on a phone. When the dashboard
   picture is retaken, update these figures with it. */
const OVERDUE = [
  { number: "INV0009", customer: "Salt River Catering", owed: "R 2,471.31", since: "22 Nov" },
  { number: "INV0019", customer: "Salt River Catering", owed: "R 1,981.78", since: "13 Dec" },
  { number: "INV0022", customer: "Athlone Community Hall", owed: "R 3,012.77", since: "17 Dec" },
];

export function AiTerminalPreview() {
  return (
    <div className="mx-auto w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0c1322] text-left shadow-[0_40px_70px_-40px_rgba(11,31,94,0.6)]">
      <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3 sm:px-5">
        <CopilotMark className="h-6 w-6" />
        <span className="font-display text-base font-bold text-white">AIBOS Assistant</span>
        <span className="ml-auto rounded-full border border-white/15 px-2.5 py-0.5 text-xs font-medium text-slate-300">Example</span>
      </div>
      <div className="space-y-3 px-4 py-4 text-sm leading-relaxed text-slate-200 sm:px-5">
        <p className="ml-auto w-fit rounded-2xl rounded-br-md border border-blue-400/25 bg-blue-500/20 px-3.5 py-2 text-white">Who owes me money?</p>
        <p>
          6 invoices are overdue, <b className="font-bold text-white">R 14,950.80</b> in total. The oldest first:
        </p>
        <ul className="divide-y divide-white/[0.08] rounded-xl border border-white/10 bg-white/[0.03]">
          {OVERDUE.map((i) => (
            <li key={i.number} className="flex items-baseline justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium text-white">{i.customer}</span>
                <span className="text-xs text-slate-400">
                  {i.number}, overdue since {i.since}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-white">{i.owed}</span>
            </li>
          ))}
        </ul>
        <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/[0.08] px-3.5 py-3">
          <p className="font-medium text-white">Email Salt River Catering a reminder about their overdue invoices</p>
          <p className="mt-0.5 text-xs text-slate-300">Waiting for your approval</p>
          {/* A picture of the buttons, not buttons. */}
          <div className="mt-2.5 flex gap-2 text-xs font-semibold" aria-hidden>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-[#0a1428]">
              <Check className="h-3.5 w-3.5" />
              Approve
            </span>
            <span className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200">Reject</span>
          </div>
        </div>
      </div>
    </div>
  );
}
