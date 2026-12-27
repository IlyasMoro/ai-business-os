import Link from "next/link";
import type { ComponentType } from "react";
import { ArrowRight } from "@/components/ui/icons";
import type { Headline, HeadlineTopic } from "@/lib/dashboard-headline";
import { APP_TIME_ZONE } from "@/lib/utils";

export type AttentionItem = {
  label: string;
  count: number;
  href: string;
  icon: ComponentType<{ className?: string }>;
  topic: HeadlineTopic;
  /** red for money or stock at risk, amber for things waiting on someone. */
  tone: "red" | "amber";
};

const TONE = {
  red: "border-red-400/25 bg-red-500/10 text-red-200 hover:bg-red-500/15 light:border-red-200 light:bg-red-50 light:text-red-700",
  amber:
    "border-amber-400/25 bg-amber-500/10 text-amber-100 hover:bg-amber-500/15 light:border-amber-200 light:bg-amber-50 light:text-amber-800",
};

/**
 * The top of the dashboard, kept low so the figures stay in sight: the most
 * important thing in the business today as one sentence that opens the list
 * behind it (lib/dashboard-headline.ts), next to it whatever else is waiting,
 * and one thin line below with something useful (greeting-side.tsx). Small
 * screens also get the date; wider ones have it in the top bar.
 */
export function GreetingStrip({ headline, attention = [], side, footer }: { headline: Headline; attention?: AttentionItem[]; side?: React.ReactNode; footer?: React.ReactNode }) {
  const dateLine = new Date().toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIME_ZONE });
  // Zero drops out, and so does what the sentence already says.
  const open = attention.filter((a) => a.count > 0 && a.topic !== headline.topic);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-cyan-400/20 glass light:border-cyan-200">
      {/* Soft brand glow behind the sentence. */}
      <span aria-hidden className="pointer-events-none absolute -left-24 -top-32 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl" />
      <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
      <div className="relative flex flex-col gap-3 px-5 py-4 xl:flex-row xl:items-center xl:justify-between xl:gap-6">
        <div className="min-w-0">
          <p className="mb-1 text-sm font-medium text-cyan-300 lg:hidden light:text-cyan-700">{dateLine}</p>
          <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl light:text-slate-900">
            {headline.href ? (
              <Link href={headline.href} title={headline.detail} className="group rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
                {headline.title}
                <ArrowRight aria-hidden className="ml-2 inline h-4.5 w-4.5 align-[-1px] text-cyan-300 transition-transform duration-150 group-hover:translate-x-1 motion-reduce:transition-none light:text-cyan-700" />
              </Link>
            ) : (
              headline.title
            )}
          </h1>
          {/* With nothing else in the card there is room for the explanation. */}
          {headline.detail && open.length === 0 && !side && <p className="mt-1 text-sm text-slate-300 light:text-slate-600">{headline.detail}</p>}
        </div>
        {open.length > 0 && (
          <div className="flex flex-wrap gap-2 xl:shrink-0 xl:justify-end">
            {open.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${TONE[item.tone]} ${item.tone === "red" ? "alert-beat" : ""}`}
              >
                <item.icon className="h-4 w-4" />
                <span className="tabular-nums font-bold">{item.count}</span>
                {item.label}
              </Link>
            ))}
          </div>
        )}
        {side}
      </div>
      {footer && <div className="relative border-t border-white/[0.07] px-5 py-2.5 light:border-slate-900/10">{footer}</div>}
    </section>
  );
}
