"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select, Textarea } from "@/components/ui-dark/input";
import { SuggestInput } from "@/components/ui-dark/suggest-input";
import { BranchSelect, type BranchPicker } from "@/components/layout/branch-select";
import { createBill } from "@/lib/actions/bills";
import { vatInside } from "@/lib/bill-rules";

const addDays = (day: string, n: number) => new Date(new Date(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** The total and the VAT in it. VAT is worked out from the total until
 * someone types a figure of their own. */
export function TotalAndVat({ rate, total = "", tax, locked = false }: { rate: number; total?: string; tax?: string; locked?: boolean }) {
  const [amount, setAmount] = useState(total);
  const [vat, setVat] = useState(tax);
  const worked = rate > 0 && Number(amount) > 0 ? vatInside(Number(amount), rate).toFixed(2) : "";
  return (
    <>
      <div>
        <Label htmlFor="totalAmount">Total, with VAT</Label>
        <Input id="totalAmount" name="totalAmount" inputMode="decimal" type="number" step="0.01" min="0.01" required readOnly={locked} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="taxAmount">VAT in it</Label>
        <Input id="taxAmount" name="taxAmount" inputMode="decimal" type="number" step="0.01" min="0" value={vat ?? worked} onChange={(e) => setVat(e.target.value)} />
        <p className="mt-1 text-xs text-slate-500">{rate > 0 ? `Worked out at ${rate}%. Use 0 when the supplier charges no VAT.` : "Leave empty when there is no VAT on the bill."}</p>
      </div>
    </>
  );
}

export function BillForm({
  suppliers,
  categories,
  branches,
  today,
  rate,
  supplierId = "",
}: {
  suppliers: { id: string; name: string; paymentDays: number }[];
  categories: string[];
  branches: BranchPicker | null;
  today: string;
  rate: number;
  supplierId?: string;
}) {
  const [state, action, pending] = useActionState(createBill, undefined);
  const [supplier, setSupplier] = useState(supplierId);
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(today);
  // Follows the supplier's terms until someone picks a day.
  const [due, setDue] = useState<string | null>(null);
  const days = suppliers.find((s) => s.id === supplier)?.paymentDays ?? 30;

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="supplierId">Supplier</Label>
          <Select id="supplierId" name="supplierId" required value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            <option value="" disabled>
              Select a supplier
            </option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="reference">Their invoice number</Label>
          <Input id="reference" name="reference" maxLength={100} placeholder="As printed on the bill" />
        </div>
        <div>
          <Label htmlFor="issueDate">Date on the bill</Label>
          <Input id="issueDate" name="issueDate" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="dueDate">Pay before</Label>
          <Input id="dueDate" name="dueDate" type="date" required value={due ?? (date ? addDays(date, days) : "")} onChange={(e) => setDue(e.target.value)} />
        </div>
        <TotalAndVat rate={rate} />
      </div>
      <div>
        <Label htmlFor="category">What is it for</Label>
        <SuggestInput id="category" name="category" options={categories} value={category} onValue={setCategory} required placeholder="Rent, electricity, transport..." />
      </div>
      <div>
        <Label htmlFor="note">Note</Label>
        <Textarea id="note" name="note" rows={2} maxLength={500} />
      </div>
      {branches && <BranchSelect {...branches} />}
      {state?.message && (
        <p role="alert" className="text-sm text-red-400 light:text-red-700">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save bill"}
      </Button>
    </form>
  );
}
