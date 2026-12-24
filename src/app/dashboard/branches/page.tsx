import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { ensureMainBranch } from "@/lib/branches";
import { Badge } from "@/components/ui-dark/badge";
import { Button, LinkButton } from "@/components/ui-dark/button";
import { ChevronDown } from "@/components/ui/icons";
import { NewBranchForm } from "@/components/branches/new-branch-form";
import { CloseBranchButton } from "@/components/branches/close-branch-button";
import { formatCompactCurrency } from "@/lib/utils";
import { Input, Label } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { makeMainBranch, setBranchActive, updateBranch } from "@/lib/actions/branches";

export const metadata = { title: "Branches" };

export default async function BranchesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { error, saved } = await searchParams;
  await ensureMainBranch(session.companyId);

  const [branches, stock, openOrders, transit] = await Promise.all([
    db.branch.findMany({
      where: { companyId: session.companyId },
      orderBy: [{ isMain: "desc" }, { active: "desc" }, { name: "asc" }],
      include: {
        _count: { select: { orders: true, invoices: true, employees: { where: { status: "ACTIVE" } }, users: true } },
      },
    }),
    db.branchStock.findMany({
      where: { companyId: session.companyId, quantity: { gt: 0 } },
      select: { branchId: true, quantity: true, product: { select: { cost: true } } },
    }),
    db.order.groupBy({ by: ["branchId"], where: { companyId: session.companyId, status: { in: ["PENDING", "CONFIRMED"] } }, _count: { _all: true } }),
    db.stockTransfer.findMany({ where: { companyId: session.companyId, status: "SENT" }, select: { toBranchId: true } }),
  ]);
  const stockOf = (id: string) => stock.filter((s) => s.branchId === id);
  const several = branches.filter((b) => b.active).length > 1;
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Branches</h1>
        <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
          Each shop, office, warehouse or site your business runs. Orders, invoices, purchase orders and employees
          belong to a branch, and staff can be limited to their own branch on the Team page.
        </p>

        <div className="mt-4 space-y-2">
          <ErrorBanner code={error} />
          {saved && (
            <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400 light:text-emerald-700">
              Saved.
            </p>
          )}
        </div>

        {/* Wide screens: the new branch form in a narrow column beside the list. */}
        <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:min-w-0">
          <div className="space-y-3">
            {branches.map((b) => {
              const held = stockOf(b.id);
              const value = held.reduce((sum, s) => sum + s.quantity * s.product.cost, 0);
              const open = openOrders.find((o) => o.branchId === b.id)?._count._all ?? 0;
              const coming = transit.filter((t) => t.toBranchId === b.id).length;
              const facts = [
                { label: "Orders", value: String(b._count.orders) },
                { label: "Invoices", value: String(b._count.invoices) },
                { label: "Staff", value: String(b._count.employees) },
                { label: "Stock at cost", value: formatCompactCurrency(value) },
              ];
              const still = [
                held.length > 0 && `${formatCompactCurrency(value)} of stock`,
                open > 0 && count(open, "open order"),
                coming > 0 && `${count(coming, "transfer")} on the way`,
                b._count.employees > 0 && count(b._count.employees, "staff member"),
                b._count.users > 0 && `${count(b._count.users, "user")} who can only see this branch`,
              ].filter((x): x is string => Boolean(x));
              return (
                <details key={b.id} className="group rounded-2xl border border-white/[0.09] glass light:border-white/80">
                  <summary className="block cursor-pointer list-none rounded-2xl px-5 py-4 transition-colors hover:bg-white/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-slate-50 light:text-slate-900">{b.name}</span>
                      <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[11px] tabular-nums text-slate-400 light:border-slate-200 light:text-slate-500">{b.code}</span>
                      {b.isMain && <Badge tone="blue">Main</Badge>}
                      {!b.active && <Badge tone="slate">Closed</Badge>}
                      <ChevronDown className="ml-auto h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" />
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-400 light:text-slate-500">{b.address || "No address yet"}</span>
                    <span className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {facts.map((f) => (
                        <span key={f.label}>
                          <span className="block text-xs text-slate-500">{f.label}</span>
                          <span className="block font-semibold tabular-nums text-slate-100 light:text-slate-800">{f.value}</span>
                        </span>
                      ))}
                    </span>
                  </summary>

                  <div className="border-t border-white/[0.06] px-5 py-4 light:border-slate-200">
                    <form action={updateBranch.bind(null, b.id)} className="grid gap-4 sm:grid-cols-6">
                      <div className="sm:col-span-1">
                        <Label htmlFor={`code-${b.id}`}>Short code</Label>
                        <Input id={`code-${b.id}`} name="code" defaultValue={b.code} maxLength={12} required className="tabular-nums uppercase" />
                      </div>
                      <div className="sm:col-span-2">
                        <Label htmlFor={`name-${b.id}`}>Name</Label>
                        <Input id={`name-${b.id}`} name="name" defaultValue={b.name} maxLength={100} required />
                      </div>
                      <div className="sm:col-span-3">
                        <Label htmlFor={`address-${b.id}`}>Address (optional)</Label>
                        <Input id={`address-${b.id}`} name="address" defaultValue={b.address ?? ""} maxLength={300} />
                      </div>
                      <div className="sm:col-span-6">
                        <SubmitButton pendingText="Saving...">Save changes</SubmitButton>
                      </div>
                    </form>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.06] pt-4 light:border-slate-200">
                      {!b.isMain && b.active && (
                        <form action={makeMainBranch.bind(null, b.id)}>
                          <Button type="submit" variant="secondary" size="sm">Make main branch</Button>
                        </form>
                      )}
                      {!b.isMain && b.active && (
                        <CloseBranchButton action={setBranchActive.bind(null, b.id, false)} name={b.name} still={still} />
                      )}
                      {!b.active && (
                        <form action={setBranchActive.bind(null, b.id, true)}>
                          <Button type="submit" variant="secondary" size="sm">Open again</Button>
                        </form>
                      )}
                      {several && b.active && (
                        <LinkButton href="/dashboard/reports/branches" variant="ghost" size="sm">
                          Compare results
                        </LinkButton>
                      )}
                      {b.isMain && (
                        <p className="self-center text-xs text-slate-500">
                          The main branch gets records created automatically, such as reorders and retailer orders.
                        </p>
                      )}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>

          <NewBranchForm codes={branches.map((b) => b.code)} />
        </div>
      </div>
    </div>
  );
}
