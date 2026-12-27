"use client";

import { startTransition, useActionState } from "react";
import type { DeliveryFormState } from "@/lib/actions/deliveries";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Textarea } from "@/components/ui-dark/input";

export type DeliveryLine = { productId: string; name: string; sku: string; left: number; leftText: string; step: string };
type Values = { address?: string | null; phone?: string | null; driverName?: string | null; note?: string | null };

/** Where the goods go and who brings them; shared by new and edit. */
export function DeliveryDetails({ values }: { values: Values }) {
  return (
    <>
      <div>
        <Label htmlFor="address">Delivery address</Label>
        <Textarea id="address" name="address" rows={2} maxLength={500} defaultValue={values.address ?? ""} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="phone">Phone of the customer</Label>
          <Input id="phone" name="phone" type="tel" maxLength={40} defaultValue={values.phone ?? ""} />
        </div>
        <div>
          <Label htmlFor="driverName">Driver (optional)</Label>
          <Input id="driverName" name="driverName" maxLength={120} defaultValue={values.driverName ?? ""} />
        </div>
      </div>
      <div>
        <Label htmlFor="note">Note for the driver (optional)</Label>
        <Input id="note" name="note" maxLength={500} defaultValue={values.note ?? ""} placeholder="For example, use the back entrance" />
      </div>
    </>
  );
}

export function DeliveryForm({ action, lines, values }: { action: (state: DeliveryFormState, f: FormData) => Promise<DeliveryFormState>; lines: DeliveryLine[]; values: Values }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      onSubmit={(e) => {
        // Sent by hand, so a message about one field doesn't empty the others.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-4 p-5"
    >
      <fieldset>
        <legend className="mb-1.5 block text-sm font-medium text-slate-300 light:text-slate-600">What goes along</legend>
        <ul className="divide-y divide-white/[0.06] rounded-md border border-white/10 light:divide-slate-200 light:border-slate-300">
          {lines.map((l) => (
            <li key={l.productId} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-slate-50 light:text-slate-900">{l.name}</p>
                <p className="text-xs text-slate-500">
                  {l.sku}, {l.leftText} still to deliver
                </p>
              </div>
              <Input name={`qty_${l.productId}`} type="number" min="0" max={l.left} step={l.step} defaultValue={l.left} aria-label={`Quantity of ${l.name}`} className="w-24 shrink-0 text-right" />
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-slate-500">Send less if it goes in parts. The rest stays open for the next note.</p>
      </fieldset>
      <DeliveryDetails values={values} />
      {state?.message && (
        <p role="alert" className="text-sm text-red-400 light:text-red-700">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Making the note..." : "Make the delivery note"}
      </Button>
    </form>
  );
}
