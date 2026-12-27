import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui-dark/card";
import { StatusBadge } from "@/components/ui-dark/badge";
import { LinkButton } from "@/components/ui-dark/button";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { DocumentsSection } from "@/components/documents/documents-section";
import { getLeaveRules } from "@/lib/leave-data";
import { LEAVE_LABEL, leaveBalances } from "@/lib/leave";
import { LeaveForm } from "@/components/hr/leave-form";
import { LeaveList, daysText } from "@/components/hr/leave-list";
import { deleteEmployee } from "@/lib/actions/hr";
import { Pencil } from "@/components/ui/icons";
import { BackButton } from "@/components/ui-dark/back-button";

export const metadata = { title: "Employee" };

const statusTone = {
  ACTIVE: "green",
  TERMINATED: "slate",
} as const;

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const session = await requireRole(["OWNER", "ADMIN"]);

  const [employee, documents, tasks, payrollItems, leave, rules] = await Promise.all([
    db.employee.findUnique({ where: { id, companyId: session.companyId, ...(await lockedWhere()) } }),
    db.document.findMany({
      where: { companyId: session.companyId, entityType: "EMPLOYEE", entityId: id },
      select: { id: true, filename: true, size: true, mimeType: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    db.task.findMany({
      where: { assigneeId: id, project: { companyId: session.companyId } },
      include: { project: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    db.payrollItem.findMany({
      where: { employeeId: id, payrollRun: { companyId: session.companyId } },
      include: { payrollRun: { select: { id: true, periodStart: true, periodEnd: true, status: true } } },
      orderBy: { payrollRun: { periodEnd: "desc" } },
      take: 10,
    }),
    db.leaveRequest.findMany({ where: { employeeId: id, companyId: session.companyId }, orderBy: { startDate: "desc" } }),
    getLeaveRules(session.companyId),
  ]);

  if (!employee) notFound();
  const balances = leaveBalances(employee.hireDate, leave, rules, new Date());

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <BackButton href="/dashboard/hr" label="Back to HR" />
        {error === "in-use" && (
          <p className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 light:text-red-700">
            This employee can&apos;t be deleted because they&apos;re referenced in a payroll run.
          </p>
        )}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">{employee.name}</h1>
              <StatusBadge status={employee.status} tone={statusTone[employee.status]} />
            </div>
            {employee.position && <p className="mt-1 text-slate-400 light:text-slate-500">{employee.position}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href={`/dashboard/hr/${employee.id}/edit`} variant="secondary" size="sm">
              <Pencil className="h-4 w-4" />
              Edit
            </LinkButton>
            <LinkButton href={`/dashboard/hr/${employee.id}/tax`} variant="secondary" size="sm">
              Tax details
            </LinkButton>
            <DeleteButton action={deleteEmployee.bind(null, employee.id)} />
          </div>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-500">Email</p>
              <p className="text-slate-50 light:text-slate-900">{employee.email ?? "Not set"}</p>
            </div>
            <div>
              <p className="text-slate-500">Department</p>
              <p className="text-slate-50 light:text-slate-900">{employee.department ?? "Not set"}</p>
            </div>
            <div>
              <p className="text-slate-500">Salary a month</p>
              <p className="tabular-nums text-slate-50 light:text-slate-900">{formatCurrency(employee.salary)}</p>
            </div>
            <div>
              <p className="text-slate-500">Hire date</p>
              <p className="text-slate-50 light:text-slate-900">{formatDate(employee.hireDate)}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Leave</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3">
              {balances.map((b) => (
                <div key={b.type}>
                  <p className="text-xs text-slate-500">{LEAVE_LABEL[b.type]}</p>
                  <p className={`mt-0.5 text-lg font-semibold tabular-nums ${b.left < 0 ? "text-red-400 light:text-red-700" : "text-slate-50 light:text-slate-900"}`}>
                    {daysText(b.left)} left
                  </p>
                  <p className="text-xs text-slate-500">
                    of {b.allowed}, until {formatDate(b.until)}
                  </p>
                </div>
              ))}
            </div>
            {employee.status === "ACTIVE" && (
              <div className="mt-5 border-t border-white/[0.06] pt-5 light:border-slate-200">
                <LeaveForm employees={[{ id: employee.id, name: employee.name }]} daysPerWeek={rules.daysPerWeek} />
              </div>
            )}
            {leave.length > 0 && (
              <div className="mt-4 border-t border-white/[0.06] pt-1 light:border-slate-200">
                <LeaveList rows={leave} />
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Assigned tasks</CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-500">No tasks assigned.</p>
            ) : (
              <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-center justify-between py-2 text-sm">
                    <Link
                      href={`/dashboard/projects/${task.project.id}`}
                      className="text-slate-300 light:text-slate-600 hover:text-blue-400"
                    >
                      {task.title} · {task.project.name}
                    </Link>
                    <span className="text-slate-500">{task.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Payroll history</CardTitle>
          </CardHeader>
          <CardContent>
            {payrollItems.length === 0 ? (
              <p className="text-sm text-slate-500">No payroll history yet.</p>
            ) : (
              <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
                {payrollItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2 text-sm">
                    <Link
                      href={`/dashboard/payroll/${item.payrollRun.id}`}
                      className="text-slate-300 light:text-slate-600 hover:text-blue-400"
                    >
                      {formatDate(item.payrollRun.periodStart)} to{" "}
                      {formatDate(item.payrollRun.periodEnd)}
                    </Link>
                    <span className="tabular-nums text-slate-500">{formatCurrency(item.netPay)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <DocumentsSection
          entityType="EMPLOYEE"
          entityId={employee.id}
          redirectPath={`/dashboard/hr/${employee.id}`}
          documents={documents}
        />

      </div>
    </div>
  );
}
