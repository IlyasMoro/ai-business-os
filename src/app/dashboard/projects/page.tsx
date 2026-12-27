import { formatDate } from "@/lib/utils";
import Link from "next/link";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DonutChart } from "@/components/dash-viz/donut-chart";
import { DualProgressBar } from "@/components/dash-viz/dual-progress-bar";
import { VIZ } from "@/components/dash-viz/colors";
import { StatusBadge } from "@/components/ui-dark/badge";
import { parsePage, PAGE_SIZE } from "@/lib/pagination";
import { Plus, Search, ChevronLeft, ChevronRight, Download, FolderKanban, PauseCircle, CheckCircle2 } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { buttonStyles } from "@/components/ui-dark/button";
import { fieldStyles } from "@/components/ui-dark/input";

export const metadata = { title: "Projects" };

const statusColor = {
  ACTIVE: VIZ.blue,
  COMPLETED: VIZ.emerald,
  ON_HOLD: VIZ.amber,
} as const;

function projectHref(page: number, q?: string) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/dashboard/projects?${qs}` : "/dashboard/projects";
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { page: pageParam, q } = await searchParams;
  const page = parsePage(pageParam);
  const session = await verifySession();

  const where: Prisma.ProjectWhereInput = {
    companyId: session.companyId,
    ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
  };

  const [projects, totalCount, statusGroups] = await Promise.all([
    db.project.findMany({
      where,
      include: {
        customer: { select: { name: true } },
        tasks: { select: { status: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.project.count({ where }),
    db.project.groupBy({ by: ["status"], where: { companyId: session.companyId }, _count: { _all: true } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const statusMap = new Map(statusGroups.map((g) => [g.status, g._count._all]));

  const now = new Date().getTime();

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
            {totalCount} project{totalCount === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <form method="GET" className="relative w-full min-w-48 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute z-10 left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input aria-label="Search projects"
              type="search"
              autoComplete="off"
              name="q"
              placeholder="Search projects..."
              defaultValue={q}
              className={fieldStyles("pl-9")}
            />
          </form>
          <a
            href="/api/export/projects"
            className={buttonStyles("secondary")}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
          <Link
            href="/dashboard/projects/new"
            className={buttonStyles("primary")}
          >
            <Plus className="h-4 w-4" />
            New project
          </Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Active projects" value={statusMap.get("ACTIVE") ?? 0} icon={FolderKanban} color={VIZ.blue} hint="In progress now" />
        <KpiCard label="On hold" value={statusMap.get("ON_HOLD") ?? 0} icon={PauseCircle} color={VIZ.amber} hint="Paused, waiting on something" />
        <KpiCard label="Completed" value={statusMap.get("COMPLETED") ?? 0} icon={CheckCircle2} color={VIZ.emerald} hint="Finished and delivered" />
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-start sm:justify-center">
          <DonutChart
            title="Projects by status"
            centerValue={String(totalCount)}
            centerLabel="projects"
            slices={[
              { label: "Active", value: statusMap.get("ACTIVE") ?? 0, color: statusColor.ACTIVE },
              { label: "Completed", value: statusMap.get("COMPLETED") ?? 0, color: statusColor.COMPLETED },
              { label: "On hold", value: statusMap.get("ON_HOLD") ?? 0, color: statusColor.ON_HOLD },
            ]}
          />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 glass">
        {projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title={q ? "No projects match your search" : "No projects yet"}
            description={q ? "Try a different search term, or clear it to see everything." : "Create a project to plan tasks and track progress."}
            action={q ? { href: "/dashboard/projects", label: "Clear search", variant: "secondary" } : { href: "/dashboard/projects/new", label: "New project" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] light:border-slate-200 text-left text-slate-500">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Progress</th>
                  <th className="px-5 py-3 font-medium">Due date</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => {
                  const totalTasks = project.tasks.length;
                  const doneTasks = project.tasks.filter((t) => t.status === "DONE").length;
                  const completionPct = totalTasks > 0 ? (doneTasks / totalTasks) * 100 : 0;
  
                  let timelinePct = 0;
                  let overdue = false;
                  if (project.dueDate) {
                    const start = project.createdAt.getTime();
                    const due = project.dueDate.getTime();
                    const span = Math.max(1, due - start);
                    timelinePct = ((now - start) / span) * 100;
                    overdue = now > due && project.status !== "COMPLETED";
                    timelinePct = Math.max(0, Math.min(100, timelinePct));
                  }
  
                  return (
                    <tr key={project.id} className="border-b border-white/[0.04] last:border-0">
                      <td className="px-5 py-3">
                        <Link
                          href={`/dashboard/projects/${project.id}`}
                          className="font-semibold text-slate-50 light:text-slate-900 hover:text-blue-400"
                        >
                          {project.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-slate-400 light:text-slate-500">{project.customer?.name ?? "Not set"}</td>
                      <td className="px-5 py-3">
                        <StatusBadge status={project.status} color={statusColor[project.status]} />
                      </td>
                      <td className="px-5 py-3">
                        {project.dueDate ? (
                          <DualProgressBar
                            completionPct={completionPct}
                            secondaryPct={timelinePct}
                            secondaryLabel="Timeline"
                            secondaryCritical={overdue}
                          />
                        ) : (
                          <span className="text-xs text-slate-500">
                            {totalTasks > 0 ? `${Math.round(completionPct)}% tasks done` : "No tasks"}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-400 light:text-slate-500">
                        {project.dueDate ? formatDate(project.dueDate) : "No due date"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-white/[0.06] light:border-slate-200 px-5 py-3">
            <p className="text-sm text-slate-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={projectHref(page - 1, q)}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-300 light:text-slate-600 transition-colors hover:bg-white/5"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Link>
              ) : (
                <span className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-700 light:text-slate-300">
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={projectHref(page + 1, q)}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-300 light:text-slate-600 transition-colors hover:bg-white/5"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Link>
              ) : (
                <span className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-700 light:text-slate-300">
                  Next
                  <ChevronRight className="h-4 w-4" />
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
