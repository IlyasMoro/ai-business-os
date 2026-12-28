import Image from "next/image";
import dashboardOverview from "../../../public/screenshots/dashboard-overview.webp";

export function ProductPreview() {
  return (
    <div className="mx-auto w-full overflow-hidden rounded-2xl border border-white/10 bg-black/60 shadow-2xl shadow-black/40 backdrop-blur-xl">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
        </div>
        <div className="flex-1 rounded-md bg-white/5 px-3 py-1 text-center font-mono text-xs text-slate-500">
          app.yourcompany.com/dashboard
        </div>
      </div>
      <Image
        src={dashboardOverview}
        alt="The AIBOS home page of an example company: money overdue, revenue, expenses, profit, projects and customers"
        className="w-full"
        sizes="(min-width: 1280px) 1216px, 100vw"
        priority
      />
    </div>
  );
}
