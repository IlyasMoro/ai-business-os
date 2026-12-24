"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label } from "@/components/ui-dark/input";
import { createBranch } from "@/lib/actions/branches";
import { suggestBranchCode } from "@/lib/branch-code";

export function NewBranchForm({ codes }: { codes: string[] }) {
  const [state, formAction, pending] = useActionState(createBranch, undefined);
  const [name, setName] = useState("");
  // Follows the name until someone types a code of their own.
  const [ownCode, setOwnCode] = useState<string | null>(null);
  const code = ownCode ?? suggestBranchCode(name, codes);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // Sent by hand, or React would empty the form after an error.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-4 rounded-2xl border border-white/[0.09] p-5 glass lg:order-first light:border-white/80"
    >
      <p className="font-semibold text-slate-50 light:text-slate-900">New branch</p>
      <div>
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" placeholder="Cape Town" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div>
        <Label htmlFor="code">Short code</Label>
        <Input
          id="code"
          name="code"
          placeholder="CPT"
          maxLength={12}
          value={code}
          onChange={(e) => setOwnCode(e.target.value.toUpperCase())}
          aria-invalid={state?.field === "code" || undefined}
          aria-describedby="code-help"
          className="tabular-nums uppercase"
          required
        />
        <p id="code-help" className="mt-1 text-xs text-slate-400 light:text-slate-500">
          Made from the name. You can change it.
        </p>
      </div>
      <div>
        <Label htmlFor="address">Address (optional)</Label>
        <Input id="address" name="address" placeholder="12 Long Street, Cape Town, 8001" maxLength={300} aria-describedby="address-help" />
        <p id="address-help" className="mt-1 text-xs text-slate-400 light:text-slate-500">
          Printed on this branch&apos;s invoices, quotes and orders.
        </p>
      </div>
      {state?.message && (
        <p role="alert" className="text-sm text-red-400 light:text-red-700">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating..." : "Create branch"}
      </Button>
    </form>
  );
}
