import { COMPANY_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { FlowLogo } from "@/components/brand/flow-logo";

/** The logo with "by Synmart" beside it: the landing page's bar and footer. */
export function LogoBadge({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <FlowLogo tone={onDark ? "on-dark" : "on-light"} className="h-11 sm:h-12" />
      <span className={cn("hidden border-l pl-3 text-xs font-medium leading-tight min-[420px]:block", onDark ? "border-white/15 text-slate-400" : "border-slate-200 text-slate-500")}>
        by {COMPANY_NAME}
      </span>
    </span>
  );
}
