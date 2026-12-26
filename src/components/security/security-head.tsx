import Link from "next/link";
import { cn } from "@/lib/utils";

const VIEWS = [
  { key: "watch", label: "Fraud watch", href: "/dashboard/security" },
  { key: "log", label: "Audit log", href: "/dashboard/security/log" },
  { key: "protection", label: "Protection", href: "/dashboard/security/protection" },
] as const;

/** Title and the three views of Security. */
export function SecurityHead({ view, children, action }: { view: (typeof VIEWS)[number]["key"]; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Security</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400 light:text-slate-500">{children}</p>
        </div>
        {action}
      </div>
      <nav aria-label="Security" className="mt-5 flex flex-wrap gap-1">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={v.href}
            aria-current={v.key === view ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
              v.key === view
                ? "bg-cyan-400 font-semibold text-[#0a1428]"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100 light:hover:text-slate-900"
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
