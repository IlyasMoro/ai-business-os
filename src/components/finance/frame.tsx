import { cn } from "@/lib/utils";
import { BackButton } from "@/components/ui-dark/back-button";

/** A page with a title, a line under it and buttons on the right. */
export function PageFrame({
  title,
  lead,
  tabs,
  actions,
  back,
  narrow = false,
  children,
}: {
  title: React.ReactNode;
  lead?: React.ReactNode;
  tabs?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
  narrow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className={narrow ? "mx-auto max-w-3xl" : back ? "mx-auto max-w-6xl" : undefined}>
        {back && <BackButton {...back} />}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">{title}</h1>
            {lead && <p className="mt-1 max-w-2xl text-sm text-slate-400 light:text-slate-500">{lead}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">{actions}</div>}
        </div>
        {tabs}
        {children}
      </div>
    </div>
  );
}

const TONES = {
  good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 light:text-emerald-700",
  bad: "border-red-500/30 bg-red-500/10 text-red-400 light:text-red-700",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-300 light:text-amber-800",
  info: "border-white/[0.09] bg-white/[0.03] text-slate-300 light:border-slate-200 light:bg-slate-50 light:text-slate-600",
};

export function Notice({ tone = "info", children, className }: { tone?: keyof typeof TONES; children: React.ReactNode; className?: string }) {
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={cn("mt-4 rounded-md border px-4 py-3 text-sm", TONES[tone], className)}>
      {children}
    </p>
  );
}

/** The glass box tables and forms sit in. */
export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mt-6 rounded-2xl border border-white/[0.09] glass light:border-white/80", className)}>{children}</div>;
}

export const th = "px-5 py-3 text-left font-medium";
export const thNum = "px-5 py-3 text-right font-medium";
export const td = "px-5 py-3 text-slate-400 light:text-slate-500";
export const tdNum = "whitespace-nowrap px-5 py-3 text-right tabular-nums text-slate-300 light:text-slate-700";
export const headRow = "border-b border-white/[0.06] text-slate-500 light:border-slate-200";
export const bodyRow = "border-b border-white/[0.04] last:border-0 light:border-slate-100";
export const link = "text-cyan-300 hover:text-cyan-200 light:text-cyan-800 light:hover:text-cyan-900";
export const strong = "font-semibold text-slate-50 light:text-slate-900";
