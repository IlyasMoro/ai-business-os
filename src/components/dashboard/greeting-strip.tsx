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
 * The top of the dashboard: the date and a hello, then the most important
 * thing in the business today as one sentence that opens the list behind it
 * (lib/dashboard-headline.ts), with whatever else is waiting under it
 * and something useful for this person on the right (greeting-side.tsx).
 */
export function GreetingStrip({ firstName, headline, attention = [], side }: { firstName: string; headline: Headline; attention?: AttentionItem[]; side?: React.ReactNode }) {
  const dateLine = new Date().toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIME_ZONE });
  // Zero drops out, and so does what the sentence already says.
  const open = attention.filter((a) => a.count > 0 && a.topic !== headline.topic);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-cyan-400/20 p-5 glass sm:p-6 light:border-cyan-200">
      {/* Soft brand glow behind the greeting. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent"
      />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-cyan-300 light:text-cyan-700">
            {dateLine} · Hello {firstName}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl light:text-slate-900">
            {headline.href ? (
              <Link href={headline.href} className="group rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
                {headline.title}
                <ArrowRight aria-hidden className="ml-2.5 inline h-5 w-5 align-[-1px] text-cyan-300 transition-transform duration-150 group-hover:translate-x-1 motion-reduce:transition-none light:text-cyan-700" />
              </Link>
            ) : (
              headline.title
            )}
          </h1>
          {headline.detail && <p className="mt-1.5 text-sm text-slate-300 light:text-slate-600">{headline.detail}</p>}
          {open.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {open.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${TONE[item.tone]} ${item.tone === "red" ? "alert-beat" : ""}`}
                >
                  <item.icon className="h-4 w-4" />
                  <span className="tabular-nums font-bold">{item.count}</span>
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
        {side && <div className="border-t border-white/10 pt-5 lg:w-[25rem] lg:shrink-0 lg:border-l lg:border-t-0 lg:py-1 lg:pl-7 light:border-slate-900/10">{side}</div>}
      </div>
    </section>
  );
}
