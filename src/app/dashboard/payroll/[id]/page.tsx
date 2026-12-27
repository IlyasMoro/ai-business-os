import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui-dark/card";
import { StatusBadge } from "@/components/ui-dark/badge";
import { Button, LinkButton } from "@/components/ui-dark/button";
import { Input, Label } from "@/components/ui-dark/input";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { PayrollItemForm } from "@/components/payroll/payroll-item-form";
import { PayrollRunStatusForm } from "@/components/payroll/payroll-run-status-form";
import { ErrorBanner } from "@/components/ui/error-banner";
import { deletePayrollRun, removePayrollItem, duplicatePayrollRun, splitDeductions } from "@/lib/actions/payroll";
import { toDateInputValue, formatCurrency, formatDate } from "@/lib/utils";
import { Download, Lock } from "@/components/ui/icons";
import { getLeaveRules } from "@/lib/leave-data";
import { unpaidLeaveInPeriod } from "@/lib/leave";
import { payParts } from "@/lib/sars";
import { nextPeriod } from "@/lib/payroll-math";
import { BackButton } from "@/components/ui-dark/back-button";

export const metadata = { title: "Payroll run" };

const statusTone = {
  DRAFT: "slate",
  PROCESSED: "blue",
  PAID: "green",
} as const;

export default async function PayrollRunDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; why?: string }>;
}) {
  const { id } = await params;
  const { error, why } = await searchParams;
  const session = await requireRole(["OWNER", "ADMIN"]);

  const payrollRun = await db.payrollRun.findUnique({
    where: { id, companyId: session.companyId },
    include: {
      items: { include: { employee: true } },
    },
  });

  if (!payrollRun) notFound();

  const employees = await db.employee.findMany({
    where: { companyId: session.companyId, status: "ACTIVE" },
    select: { id: true, name: true, salary: true },
    orderBy: { name: "asc" },
  });

  // Approved unpaid leave in this period, to take off the pay.
  const period = { start: payrollRun.periodStart, end: payrollRun.periodEnd };
  const [unpaid, rules] = await Promise.all([
    db.leaveRequest.findMany({
      where: { companyId: session.companyId, type: "UNPAID", status: "APPROVED", startDate: { lte: period.end }, endDate: { gte: period.start } },
      select: { employeeId: true, startDate: true, endDate: true, days: true },
    }),
    getLeaveRules(session.companyId),
  ]);
  const staff = employees.map((e) => {
    const own = unpaid.filter((u) => u.employeeId === e.id);
    return { ...e, unpaid: own.length > 0 ? unpaidLeaveInPeriod(own, period, rules.daysPerWeek) : null };
  });

  const paid = payrollRun.status === "PAID";
  // What paying this run booked in Accounting. Runs paid before AIBOS did
  // that have none.
  const booked = paid
    ? await db.transaction.aggregate({ where: { companyId: session.companyId, id: { startsWith: `payroll-${payrollRun.id}-` } }, _sum: { amount: true } })
    : null;

  const { start: nextPeriodStart, end: nextPeriodEnd } = nextPeriod(payrollRun.periodStart, payrollRun.periodEnd);

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <BackButton href="/dashboard/payroll" label="Back to payroll" />
        <ErrorBanner code={error} />
        {why && <p className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 light:text-red-700">{why}</p>}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">
                {formatDate(payrollRun.periodStart)} to{" "}
                {formatDate(payrollRun.periodEnd)}
              </h1>
              <StatusBadge status={payrollRun.status} tone={statusTone[payrollRun.status]} />
            </div>
            {payrollRun.processedAt && (
              <p className="mt-1 text-sm text-slate-500">
                Processed {formatDate(payrollRun.processedAt)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PayrollRunStatusForm payrollRunId={payrollRun.id} status={payrollRun.status} />
            {!paid && <DeleteButton action={deletePayrollRun.bind(null, payrollRun.id)} />}
          </div>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent>
            {payrollRun.items.length > 0 && (
              <ul className="mb-4 divide-y divide-white/[0.06] light:divide-slate-200">
                {payrollRun.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div>
                      <p className="font-semibold text-slate-50 light:text-slate-900">{item.employee.name}</p>
                      <p className="text-xs tabular-nums text-slate-500">
                        Gross {formatCurrency(item.grossPay)} − Deductions {formatCurrency(item.deductions)} =
                        Net {formatCurrency(item.netPay)}
                      </p>
                      {item.paye !== null || item.uif !== null ? (
                        <p className="text-xs tabular-nums text-slate-500">
                          PAYE {formatCurrency(item.paye ?? 0)}, UIF {formatCurrency(item.uif ?? 0)}
                          {payParts(item).other > 0 && `, other ${formatCurrency(payParts(item).other)}`}
                        </p>
                      ) : (
                        item.deductions > 0 && (
                          <details className="mt-1">
                            <summary className="cursor-pointer list-none text-xs font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-800">Fill in PAYE and UIF for SARS</summary>
                            <form action={splitDeductions.bind(null, payrollRun.id, item.id)} className="mt-2 flex flex-wrap items-end gap-2">
                              <Input name="paye" type="number" min="0" max={item.deductions} step="0.01" required defaultValue={payParts(item).paye} aria-label={`PAYE of ${item.employee.name}`} className="w-28" />
                              <Input name="uif" type="number" min="0" max={item.deductions} step="0.01" required defaultValue={payParts(item).uif} aria-label={`UIF of ${item.employee.name}`} className="w-28" />
                              <Button type="submit" variant="secondary">
                                Save
                              </Button>
                            </form>
                          </details>
                        )
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <LinkButton href={`/api/payroll-items/${item.id}/payslip`} variant="ghost" size="sm">
                        <Download className="h-4 w-4" />
                        Payslip
                      </LinkButton>
                      {!paid && (
                        <DeleteButton
                          action={removePayrollItem.bind(null, payrollRun.id, item.id)}
                          confirmMessage="Remove this payroll item?"
                          label=""
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {paid ? (
              <p className="flex items-start gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] p-4 text-sm text-slate-300 light:border-slate-200 light:bg-slate-50 light:text-slate-600">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Paid runs are locked.{" "}
                  {booked?._sum.amount ? (
                    <>
                      {formatCurrency(booked._sum.amount)} in wages, before deductions, is in{" "}
                      <Link href="/dashboard/accounting?q=Wages" className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                        Accounting
                      </Link>
                      .
                    </>
                  ) : (
                    "Its wages were not added to Accounting automatically."
                  )}{" "}
                  To correct something, move the run back to Processed.
                </span>
              </p>
            ) : (
              <>
            <PayrollItemForm payrollRunId={payrollRun.id} periodEnd={toDateInputValue(payrollRun.periodEnd)} days={Math.round((payrollRun.periodEnd.getTime() - payrollRun.periodStart.getTime()) / 86_400_000) + 1} employees={staff} />
                <p className="mt-3 text-xs text-slate-400 light:text-slate-500">
                  Choosing Paid locks the run and adds the wages to Accounting, so don&apos;t type them in there as well.
                </p>
              </>
            )}
            <p className="mt-4 text-right text-sm font-semibold tabular-nums text-amber-400 light:text-amber-800">
              Total: {formatCurrency(payrollRun.totalAmount)}
            </p>
          </CardContent>
        </Card>

        {payrollRun.items.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Start next period</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-slate-400 light:text-slate-500">
                Copy this run&apos;s {payrollRun.items.length} line item{payrollRun.items.length === 1 ? "" : "s"} into
                a new draft period.
              </p>
              <form
                action={duplicatePayrollRun.bind(null, payrollRun.id)}
                className="flex flex-wrap items-end gap-4"
              >
                <div>
                  <Label htmlFor="periodStart">Period start</Label>
                  <Input
                    id="periodStart"
                    name="periodStart"
                    type="date"
                    defaultValue={toDateInputValue(nextPeriodStart)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="periodEnd">Period end</Label>
                  <Input
                    id="periodEnd"
                    name="periodEnd"
                    type="date"
                    defaultValue={toDateInputValue(nextPeriodEnd)}
                    required
                  />
                </div>
                <Button type="submit" variant="secondary">
                  Copy to new run
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

      </div>
    </div>
  );
}
