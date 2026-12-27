"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select, FieldError } from "@/components/ui-dark/input";
import { addPayrollItem } from "@/lib/actions/payroll";
import type { PayrollItemFormState } from "@/lib/validation/payroll";
import { estimateDeductions, taxYearFor, type AgeGroup } from "@/lib/payroll-tax";
import { formatCurrency } from "@/lib/utils";

const EMPTY = { employeeId: "", gross: "", paye: "0", uif: "0", age: "under65" as AgeGroup, medical: "0", other: "0" };

/** Adds one person to a pay run. Picking the employee fills in their monthly
 * salary; PAYE and UIF are worked out under the form and only used when
 * asked, so nobody's deductions change without a person deciding. */
export function PayrollItemForm({
  payrollRunId,
  periodEnd,
  days,
  employees,
}: {
  payrollRunId: string;
  /** The run's last day, "2026-12-31": decides the tax year. */
  periodEnd: string;
  /** How many days the run covers: the estimate is for a full month. */
  days: number;
  employees: { id: string; name: string; salary: number; unpaid: { days: number; share: number } | null }[];
}) {
  const [form, setForm] = useState(EMPTY);
  const set = (change: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...change }));
  const [state, formAction, pending] = useActionState(async (previous: PayrollItemFormState, data: FormData): Promise<PayrollItemFormState> => {
    const result = await addPayrollItem(payrollRunId, previous, data);
    if (!result?.errors && !result?.message) setForm(EMPTY);
    return result;
  }, undefined);

  const employee = employees.find((p) => p.id === form.employeeId);
  const unpaid = employee?.unpaid && employee.unpaid.days > 0 && employee.salary > 0 ? employee.unpaid : null;
  const lost = unpaid ? Math.round(employee!.salary * unpaid.share * 100) / 100 : 0;

  const year = taxYearFor(periodEnd);
  const gross = Number(form.gross) || 0;
  const estimate = year && gross > 0 ? estimateDeductions(year, gross, form.age, Number(form.medical) || 0) : null;
  const total = Math.round(((Number(form.paye) || 0) + (Number(form.uif) || 0) + (Number(form.other) || 0)) * 100) / 100;

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // Sent by hand: React would empty the boxes after sending, also when
        // something was wrong and has to be corrected.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="mt-4"
    >
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-3">
          <Label htmlFor="item-employee">Employee</Label>
          <Select
            id="item-employee"
            name="employeeId"
            value={form.employeeId}
            onChange={(e) => {
              const salary = employees.find((p) => p.id === e.target.value)?.salary ?? 0;
              set({ employeeId: e.target.value, ...(salary > 0 ? { gross: String(salary) } : {}) });
            }}
            required
          >
            <option value="" disabled>
              Select an employee
            </option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </Select>
          <FieldError messages={state?.errors?.employeeId} />
        </div>
        <div>
          <Label htmlFor="item-gross">Gross pay (R)</Label>
          <Input id="item-gross" name="grossPay" type="number" min="0" step="0.01" value={form.gross} onChange={(e) => set({ gross: e.target.value })} required />
          <FieldError messages={state?.errors?.grossPay} />
        </div>
        <div>
          <Label htmlFor="item-paye">PAYE (R)</Label>
          <Input id="item-paye" name="paye" type="number" min="0" step="0.01" value={form.paye} onChange={(e) => set({ paye: e.target.value })} required />
          <FieldError messages={state?.errors?.paye} />
        </div>
        <div>
          <Label htmlFor="item-uif">UIF (R)</Label>
          <Input id="item-uif" name="uif" type="number" min="0" step="0.01" value={form.uif} onChange={(e) => set({ uif: e.target.value })} required />
          <FieldError messages={state?.errors?.uif} />
        </div>
        <div>
          <Label htmlFor="item-other">Other (R)</Label>
          <Input id="item-other" name="other" type="number" min="0" step="0.01" value={form.other} onChange={(e) => set({ other: e.target.value })} />
          <FieldError messages={state?.errors?.other} />
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Adding..." : "Add item"}
        </Button>
        {gross > 0 && (
          <p className="col-span-full text-sm tabular-nums text-slate-400 light:text-slate-500">
            Deductions {formatCurrency(total)}, net pay <b className="text-slate-50 light:text-slate-900">{formatCurrency(gross - total)}</b>
          </p>
        )}
        {state?.message && <p className="col-span-full text-sm text-red-400 light:text-red-700">{state.message}</p>}
      </div>

      {unpaid && employee && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-4 text-sm text-amber-200 light:text-amber-800">
          <p className="tabular-nums">
            {employee.name} has {unpaid.days} unpaid leave {unpaid.days === 1 ? "day" : "days"} in this period: {formatCurrency(lost)} off a salary of {formatCurrency(employee.salary)}.
          </p>
          <Button type="button" variant="secondary" onClick={() => set({ gross: (employee.salary - lost).toFixed(2) })}>
            Pay {formatCurrency(employee.salary - lost)}
          </Button>
        </div>
      )}
      {gross > 0 && !year && (
        <p className="mt-3 text-sm text-slate-400 light:text-slate-500">There are no tax tables for this period in AIBOS, so enter the deductions yourself.</p>
      )}
      {estimate && year && (
        <div className="mt-3 rounded-xl border border-white/[0.09] bg-white/[0.03] p-4 light:border-slate-200 light:bg-slate-50">
          <p className="text-sm font-semibold text-slate-100 light:text-slate-800">PAYE and UIF estimate, tax year {year.label}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="tax-age">Age</Label>
              <Select id="tax-age" value={form.age} onChange={(e) => set({ age: e.target.value as AgeGroup })}>
                <option value="under65">Under 65</option>
                <option value="65to74">65 to 74</option>
                <option value="75plus">75 or older</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="tax-medical">People on medical aid</Label>
              <Input id="tax-medical" type="number" min="0" max="20" step="1" value={form.medical} onChange={(e) => set({ medical: e.target.value })} />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm tabular-nums text-slate-300 light:text-slate-600">
              PAYE {formatCurrency(estimate.paye)} + UIF {formatCurrency(estimate.uif)}
            </p>
            <Button type="button" variant="secondary" onClick={() => set({ paye: String(estimate.paye), uif: String(estimate.uif) })}>
              Use these amounts
            </Button>
          </div>
          <p className="mt-3 text-xs text-slate-400 light:text-slate-500">
            {days < 27 ? `This run covers ${days} days, but the estimate is for a full month's pay.` : "For a normal full month."} Bonuses, travel allowance and pension contributions change the tax, so check those with your accountant.
          </p>
        </div>
      )}
    </form>
  );
}
