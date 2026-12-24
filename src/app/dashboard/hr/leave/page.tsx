import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import { getLeaveRules } from "@/lib/leave-data";
import { leaveBalances } from "@/lib/leave";
import { todayInSouthAfrica } from "@/lib/month-grid";
import { formatDate } from "@/lib/utils";
import { saveLeaveRules } from "@/lib/actions/leave";
import { LeaveForm } from "@/components/hr/leave-form";
import { LeaveList, daysText, type LeaveRow } from "@/components/hr/leave-list";
import { BackButton } from "@/components/ui-dark/back-button";
import { buttonStyles } from "@/components/ui-dark/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui-dark/card";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Download } from "@/components/ui/icons";

export const metadata = { title: "Leave" };

/** Who is away, what waits for approval, and what everyone has left. */
export default async function LeavePage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { error, saved } = await searchParams;
  const inBranch = await branchWhere();
  const local = todayInSouthAfrica();
  const today = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));

  const [rules, employees, leave] = await Promise.all([
    getLeaveRules(session.companyId),
    db.employee.findMany({
      where: { companyId: session.companyId, status: "ACTIVE", ...inBranch },
      orderBy: { name: "asc" },
      select: { id: true, name: true, hireDate: true, leave: { select: { type: true, status: true, startDate: true, days: true } } },
    }),
    db.leaveRequest.findMany({
      where: { companyId: session.companyId, employee: inBranch },
      orderBy: { startDate: "desc" },
      take: 300,
      include: { employee: { select: { id: true, name: true } } },
    }),
  ]);

  const waiting = leave.filter((l) => l.status === "REQUESTED").reverse();
  const approved = leave.filter((l) => l.status === "APPROVED");
  const away = approved.filter((l) => l.startDate <= today && l.endDate >= today);
  const coming = approved.filter((l) => l.startDate > today).reverse();
  const past = leave.filter((l) => l.status === "DECLINED" || (l.status === "APPROVED" && l.endDate < today)).slice(0, 20);
  const people = employees.map((e) => ({ ...e, balances: leaveBalances(e.hireDate, e.leave, rules, today) }));

  const groups: { title: string; rows: LeaveRow[] }[] = [
    { title: "Waiting for approval", rows: waiting },
    { title: "Away today", rows: away },
    { title: "Coming up", rows: coming },
    { title: "Earlier", rows: past },
  ].filter((g) => g.rows.length > 0);

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <BackButton href="/dashboard/hr" label="Back to employees" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Leave</h1>
          <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
            {away.length === 0 ? "Everyone is in today" : `${away.length} away today`}
            {waiting.length > 0 && `, ${waiting.length} waiting for approval`}.
          </p>
        </div>
        <a href="/api/export/leave" className={buttonStyles("secondary")}>
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      </div>

      <div className="mt-4 space-y-2">
        <ErrorBanner code={error} />
        {saved && <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400 light:text-emerald-700">Saved.</p>}
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Add leave</CardTitle>
        </CardHeader>
        <CardContent>
          {employees.length === 0 ? (
            <p className="text-sm text-slate-500">
              Add your employees first.{" "}
              <Link href="/dashboard/hr/new" className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                New employee
              </Link>
            </p>
          ) : (
            <LeaveForm
              daysPerWeek={rules.daysPerWeek}
              employees={people.map((p) => ({
                id: p.id,
                name: p.name,
                hint: `${p.name} has ${daysText(p.balances[0].left)} of annual leave and ${daysText(p.balances[1].left)} of sick leave left.`,
              }))}
            />
          )}
        </CardContent>
      </Card>

      {groups.map((g) => (
        <Card key={g.title} className="mt-6">
          <CardHeader>
            <CardTitle>
              {g.title} ({g.rows.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <LeaveList rows={g.rows} />
          </CardContent>
        </Card>
      ))}

      {people.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Days left</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] text-left text-slate-500 light:border-slate-200">
                    <th className="py-2 pr-4 font-medium">Employee</th>
                    <th className="py-2 pr-4 text-right font-medium">Annual</th>
                    <th className="py-2 pr-4 text-right font-medium">Sick</th>
                    <th className="py-2 pr-4 text-right font-medium">Family</th>
                    <th className="py-2 text-right font-medium">Leave year ends</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.id} className="border-b border-white/[0.04] last:border-0 light:border-slate-100">
                      <td className="py-2.5 pr-4">
                        <Link href={`/dashboard/hr/${p.id}`} className="font-medium text-slate-50 hover:text-blue-400 light:text-slate-900">
                          {p.name}
                        </Link>
                      </td>
                      {p.balances.map((b) => (
                        <td key={b.type} className={`py-2.5 pr-4 text-right tabular-nums ${b.left < 0 ? "text-red-400 light:text-red-700" : "text-slate-200 light:text-slate-700"}`}>
                          {Number(b.left.toFixed(2))} <span className="text-slate-500">of {b.allowed}</span>
                        </td>
                      ))}
                      <td className="py-2.5 text-right tabular-nums text-slate-400 light:text-slate-500">{formatDate(p.balances[0].until)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-400 light:text-slate-500">
              Counted from each person&apos;s hire date: annual and family leave per year, sick leave per 36 months. In the first six months of a job the law gives one paid
              sick day for every 26 days worked, and family leave starts after four months. Days not used in an earlier year are not added.
            </p>
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Leave rules</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-slate-400 light:text-slate-500">
            The legal minimum is 15 annual and 30 sick days for people who work five days a week, and 18 and 36 for six days. You can give more.
          </p>
          <form action={saveLeaveRules} className="grid grid-cols-2 items-end gap-3 lg:grid-cols-5">
            <div className="col-span-2 lg:col-span-1">
              <Label htmlFor="daysPerWeek">Working week</Label>
              <Select id="daysPerWeek" name="daysPerWeek" defaultValue={String(rules.daysPerWeek)}>
                <option value="5">Monday to Friday</option>
                <option value="6">Monday to Saturday</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="annualDays">Annual, a year</Label>
              <Input id="annualDays" name="annualDays" type="number" min="0" max="100" step="0.5" defaultValue={rules.annualDays} required />
            </div>
            <div>
              <Label htmlFor="sickDays">Sick, 36 months</Label>
              <Input id="sickDays" name="sickDays" type="number" min="0" max="200" step="0.5" defaultValue={rules.sickDays} required />
            </div>
            <div>
              <Label htmlFor="familyDays">Family, a year</Label>
              <Input id="familyDays" name="familyDays" type="number" min="0" max="60" step="0.5" defaultValue={rules.familyDays} required />
            </div>
            <SubmitButton variant="secondary" pendingText="Saving...">
              Save rules
            </SubmitButton>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
