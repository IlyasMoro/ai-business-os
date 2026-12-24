"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { addLeave, type LeaveFormState } from "@/lib/actions/leave";
import { LEAVE_LABEL, LEAVE_TYPES, workingDays } from "@/lib/leave";

const EMPTY = { type: "ANNUAL", start: "", end: "", note: "", days: null as string | null };

/** Records time off. The days are counted from the dates, without weekends
 * and public holidays, and can be changed for shifts and half days. */
export function LeaveForm({ employees, daysPerWeek }: { employees: { id: string; name: string; hint?: string }[]; daysPerWeek: number }) {
  const only = employees.length === 1 ? employees[0].id : "";
  const [employeeId, setEmployeeId] = useState(only);
  const [form, setForm] = useState(EMPTY);
  const set = (change: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...change }));
  const [state, formAction, pending] = useActionState(async (previous: LeaveFormState, data: FormData): Promise<LeaveFormState> => {
    const result = await addLeave(previous, data);
    if (result?.saved) {
      setForm(EMPTY);
      setEmployeeId(only);
    }
    return result;
  }, undefined);

  const end = form.end || form.start;
  // A date being typed can be a year like 0002 for a moment: don't count from there.
  const counted = form.start > "2000" && end >= form.start && end < "2100" ? workingDays(new Date(form.start), new Date(end), daysPerWeek) : null;
  const days = form.days ?? (counted === null ? "" : String(counted));
  const hint = employees.find((e) => e.id === employeeId)?.hint;

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="grid grid-cols-2 items-end gap-3 lg:grid-cols-12"
    >
      {employees.length === 1 ? (
        <input type="hidden" name="employeeId" value={employees[0].id} />
      ) : (
        <div className="col-span-2 lg:col-span-3">
          <Label htmlFor="leave-employee">Employee</Label>
          <Select id="leave-employee" name="employeeId" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} required>
            <option value="" disabled>
              Select an employee
            </option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      <div className="col-span-2 lg:col-span-3">
        <Label htmlFor="leave-type">Kind</Label>
        <Select id="leave-type" name="type" value={form.type} onChange={(e) => set({ type: e.target.value })}>
          {LEAVE_TYPES.map((t) => (
            <option key={t} value={t}>
              {LEAVE_LABEL[t]}
            </option>
          ))}
        </Select>
      </div>
      <div className="lg:col-span-2">
        <Label htmlFor="leave-start">First day</Label>
        <Input id="leave-start" name="startDate" type="date" value={form.start} onChange={(e) => set({ start: e.target.value, days: null })} required />
      </div>
      <div className="lg:col-span-2">
        <Label htmlFor="leave-end">Last day</Label>
        <Input id="leave-end" name="endDate" type="date" min={form.start || undefined} value={end} onChange={(e) => set({ end: e.target.value, days: null })} required />
      </div>
      <div className="lg:col-span-2">
        <Label htmlFor="leave-days">Working days</Label>
        <Input id="leave-days" name="days" type="number" min="0.5" step="0.5" value={days} onChange={(e) => set({ days: e.target.value })} required />
      </div>
      <div className={employees.length === 1 ? "lg:col-span-3" : "col-span-2 lg:col-span-6"}>
        <Label htmlFor="leave-note">Note (optional)</Label>
        <Input id="leave-note" name="note" maxLength={500} placeholder="Doctor's note received" value={form.note} onChange={(e) => set({ note: e.target.value })} />
      </div>
      <div className="lg:col-span-3">
        <Label htmlFor="leave-status">Status</Label>
        <Select id="leave-status" name="status" defaultValue="APPROVED">
          <option value="APPROVED">Approved</option>
          <option value="REQUESTED">Waiting for approval</option>
        </Select>
      </div>
      <Button type="submit" disabled={pending} className="lg:col-span-3">
        {pending ? "Saving..." : "Add leave"}
      </Button>
      <p className="col-span-full text-xs text-slate-400 light:text-slate-500">
        {hint ? `${hint} ` : ""}
        {counted === 0 ? "Those dates are all weekends or public holidays. " : ""}
        Weekends and public holidays are left out. Change the number for shifts or half days.
      </p>
      {state?.message && (
        <p role="alert" className="col-span-full text-sm text-red-400 light:text-red-700">
          {state.message}
        </p>
      )}
      {state?.saved && (
        <p role="status" className="col-span-full text-sm text-emerald-400 light:text-emerald-700">
          {state.saved}
        </p>
      )}
    </form>
  );
}
