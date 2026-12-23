"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select, Textarea, FieldError } from "@/components/ui-dark/input";
import { suggestCategory } from "@/lib/actions/accounting";
import type { TransactionFormState } from "@/lib/validation/accounting";
import type { CostObjectOptions } from "@/lib/controlling";
import { Sparkles } from "@/components/ui/icons";

type Action = (
  state: TransactionFormState,
  formData: FormData
) => Promise<TransactionFormState>;

export function TransactionForm({
  action,
  defaultValues,
  existingCategories = [],
  projects = [],
  costObjects = null,
  branches = null,
  submitLabel = "Save transaction",
}: {
  action: Action;
  defaultValues?: {
    type: string;
    category: string;
    amount: number;
    date: string;
    description: string | null;
    projectId?: string | null;
    costObject?: string;
  };
  existingCategories?: string[];
  projects?: { id: string; name: string }[];
  costObjects?: CostObjectOptions;
  /** Shown once there is more than one branch. defaultId "" is company wide. */
  branches?: { options: { id: string; name: string; code: string }[]; defaultId: string } | null;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [category, setCategory] = useState(defaultValues?.category ?? "");
  const [suggesting, startSuggesting] = useTransition();
  const typeRef = useRef<HTMLSelectElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  function handleSuggest() {
    const description = descriptionRef.current?.value ?? "";
    const type = (typeRef.current?.value as "INCOME" | "EXPENSE") ?? "INCOME";
    startSuggesting(async () => {
      const suggestion = await suggestCategory(description, type);
      if (suggestion) setCategory(suggestion);
    });
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="type">Type</Label>
          <Select ref={typeRef} id="type" name="type" defaultValue={defaultValues?.type ?? "INCOME"}>
            <option value="INCOME">Income</option>
            <option value="EXPENSE">Expense</option>
          </Select>
          <FieldError messages={state?.errors?.type} />
        </div>
        <div>
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            name="amount"
            type="number"
            step="0.01"
            min="0"
            defaultValue={defaultValues?.amount}
            required
          />
          <FieldError messages={state?.errors?.amount} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="category">Category</Label>
          <div className="flex gap-2">
            <Input
              id="category"
              name="category"
              list="category-options"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
            />
            <button
              type="button"
              onClick={handleSuggest}
              disabled={suggesting}
              title="Suggest a category with AI based on the description"
              className="flex shrink-0 items-center gap-1 rounded-md border border-white/[0.09] light:border-white/80 px-2.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200 disabled:opacity-50 glass"
            >
              <Sparkles className="h-4 w-4" />
            </button>
          </div>
          <datalist id="category-options">
            {existingCategories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <FieldError messages={state?.errors?.category} />
        </div>
        <div>
          <Label htmlFor="date">Date</Label>
          <Input id="date" name="date" type="date" defaultValue={defaultValues?.date} required />
          <FieldError messages={state?.errors?.date} />
        </div>
      </div>
      <div>
        <Label htmlFor="description">Description</Label>
        <Textarea
          ref={descriptionRef}
          id="description"
          name="description"
          rows={3}
          defaultValue={defaultValues?.description ?? ""}
        />
        <FieldError messages={state?.errors?.description} />
      </div>

      {projects.length > 0 && (
        <div>
          <Label htmlFor="projectId">Project (optional)</Label>
          <Select id="projectId" name="projectId" defaultValue={defaultValues?.projectId ?? ""}>
            <option value="">No project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
          <FieldError messages={state?.errors?.projectId} />
        </div>
      )}

      {branches && (
        <div>
          <Label htmlFor="branchId">Branch</Label>
          <Select id="branchId" name="branchId" defaultValue={branches.defaultId}>
            <option value="">Company wide</option>
            {branches.options.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>
          <p className="mt-1 text-xs text-slate-500">Company wide entries follow their cost center&apos;s branch, if it has one.</p>
        </div>
      )}

      {costObjects && (costObjects.centers.length > 0 || costObjects.orders.length > 0) && (
        <div>
          <Label htmlFor="costObject">Cost object</Label>
          <Select id="costObject" name="costObject" defaultValue={defaultValues?.costObject ?? ""}>
            <option value="">None</option>
            {costObjects.centers.length > 0 && (
              <optgroup label="Cost centers">
                {costObjects.centers.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            )}
            {costObjects.orders.length > 0 && (
              <optgroup label="Internal orders">
                {costObjects.orders.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
          <p className="mt-1 text-xs text-slate-500">Where this expense is controlled. Budgets are checked when you save.</p>
        </div>
      )}

      {state?.message && <p className="text-sm text-red-400 light:text-red-700">{state.message}</p>}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
