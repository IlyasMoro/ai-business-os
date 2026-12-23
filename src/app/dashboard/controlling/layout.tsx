import { ControllingShell } from "@/components/controlling/controlling-shell";
import { PlanGate } from "@/components/billing/plan-gate";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <PlanGate feature="controlling">
      <ControllingShell>{children}</ControllingShell>
    </PlanGate>
  );
}
