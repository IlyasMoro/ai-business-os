"use client";

import { Button } from "@/components/ui-dark/button";

/** Closes a branch, first saying what is still there. */
export function CloseBranchButton({ action, name, still }: { action: () => Promise<void>; name: string; still: string[] }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const left = still.length > 0 ? `${name} still has ${still.join(", ")}. ` : "";
        if (!confirm(`${left}Close ${name}? Its history stays, and you can open it again later.`)) e.preventDefault();
      }}
    >
      <Button type="submit" variant="ghost" size="sm">
        Close branch
      </Button>
    </form>
  );
}
