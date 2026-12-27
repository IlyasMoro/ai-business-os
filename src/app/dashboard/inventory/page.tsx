import { formatCurrency, CURRENCY_PREFIX } from "@/lib/utils";
import Link from "next/link";
import { verifySession, hasRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { getBranchContext } from "@/lib/branches";
import { lowStockAt } from "@/lib/stock";
import type { Prisma } from "@/generated/prisma/client";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { HorizontalBarChart } from "@/components/dash-viz/horizontal-bar-chart";
import { VIZ } from "@/components/dash-viz/colors";
import { parsePage, PAGE_SIZE } from "@/lib/pagination";
import { Plus, Search, ChevronLeft, ChevronRight, Boxes, Wallet, AlertTriangle, HeartPulse } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { buttonStyles } from "@/components/ui-dark/button";
import { fieldStyles } from "@/components/ui-dark/input";
import { formatQty } from "@/lib/quantity";

export const metadata = { title: "Inventory" };

function inventoryHref(page: number, q?: string) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/dashboard/inventory?${qs}` : "/dashboard/inventory";
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; imported?: string }>;
}) {
  const { page: pageParam, q, imported } = await searchParams;
  const page = parsePage(pageParam);
  const session = await verifySession();

  const where: Prisma.ProductWhereInput = {
    companyId: session.companyId,
    ...(q
      ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { sku: { contains: q, mode: "insensitive" as const } }, { barcode: { contains: q, mode: "insensitive" as const } }] }
      : {}),
  };

  // With a branch in view every figure is that branch's; with "All
  // branches" they are company totals, and a product is low when any
  // branch is short of it.
  const { viewBranch } = await getBranchContext();
  const viewBranchId = viewBranch?.id ?? null;

  const [productRows, totalCount, allForTotals, lowRows] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: viewBranchId ? { branchStock: { where: { branchId: viewBranchId }, select: { quantity: true } } } : undefined,
    }),
    db.product.count({ where }),
    db.product.findMany({
      where: { companyId: session.companyId },
      select: {
        id: true,
        name: true,
        stockQty: true,
        cost: true,
        ...(viewBranchId ? { branchStock: { where: { branchId: viewBranchId }, select: { quantity: true } } } : {}),
      },
    }),
    lowStockAt(session.companyId, viewBranchId),
  ]);
  const qtyOf = (p: { stockQty: number; branchStock?: { quantity: number }[] }) =>
    viewBranchId ? (p.branchStock?.[0]?.quantity ?? 0) : p.stockQty;
  const lowIds = new Set(lowRows.map((r) => r.productId));
  const products = productRows.map((p) => ({ ...p, qty: qtyOf(p), low: lowIds.has(p.id) }));

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Stock is worth what it cost, not what it will sell for.
  const totalValue = allForTotals.reduce((s, p) => s + qtyOf(p) * p.cost, 0);
  const missingCost = allForTotals.filter((p) => qtyOf(p) > 0 && p.cost === 0).length;
  const lowStockCount = lowIds.size;
  const healthyRatio =
    allForTotals.length > 0 ? ((allForTotals.length - lowStockCount) / allForTotals.length) * 100 : null;

  const topProductsByValue = allForTotals
    .map((p) => ({ label: p.name, value: qtyOf(p) * p.cost }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Products</h1>
          <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
            {totalCount} product{totalCount === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <form method="GET" className="relative w-full min-w-48 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute z-10 left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input aria-label="Search by name or SKU"
              type="search"
              autoComplete="off"
              name="q"
              placeholder="Search by name or SKU..."
              defaultValue={q}
              className={fieldStyles("pl-9")}
            />
          </form>
          <Link href="/dashboard/inventory/scan" className={buttonStyles("secondary", "md", "whitespace-nowrap")}>
            Scan
          </Link>
          <Link href="/dashboard/inventory/labels" className={buttonStyles("secondary", "md", "whitespace-nowrap")}>
            Labels
          </Link>
          {hasRole(session, ["OWNER", "ADMIN"]) && (
            <>
              <Link href="/dashboard/inventory/count" className={buttonStyles("secondary", "md", "whitespace-nowrap")}>
                Stock count
              </Link>
              <Link href="/dashboard/inventory/import" className={buttonStyles("secondary", "md", "whitespace-nowrap")}>
                Import
              </Link>
            </>
          )}
          <Link
            href="/dashboard/inventory/trace"
            className={buttonStyles("secondary", "md", "whitespace-nowrap")}
          >
            Lot trace
          </Link>
          <Link
            href="/dashboard/inventory/settings"
            className={buttonStyles("secondary", "md", "whitespace-nowrap")}
          >
            Settings
          </Link>
          <Link
            href="/dashboard/inventory/new"
            className={buttonStyles("primary")}
          >
            <Plus className="h-4 w-4" />
            New product
          </Link>
        </div>
      </div>

      {imported && (
        <p className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
          Imported {imported} product{imported === "1" ? "" : "s"}.
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Stock value at cost"
          value={totalValue}
          prefix={CURRENCY_PREFIX}
          icon={Wallet}
          color={VIZ.blue}
          hint={missingCost > 0 ? `${missingCost} product${missingCost === 1 ? " has" : "s have"} stock but no cost, so count as R 0` : undefined}
        />
        <KpiCard
          label="Low stock items"
          value={lowStockCount}
          icon={AlertTriangle}
          color={lowStockCount > 0 ? VIZ.amber : VIZ.emerald}
          hint={lowStockCount > 0 ? "At or below their reorder level" : "Everything above its reorder level"}
        />
        <KpiCard
          label="Stock health"
          value={healthyRatio ?? 0}
          suffix="%"
          icon={HeartPulse}
          color={VIZ.emerald}
          progress={healthyRatio === null ? undefined : { pct: healthyRatio, label: `${allForTotals.length - lowStockCount} of ${allForTotals.length} above reorder level` }}
          hint={healthyRatio === null ? "No products yet" : undefined}
        />
      </div>

      {topProductsByValue.length > 0 && (
        <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
          <h2 className="mb-4 text-sm font-semibold text-slate-50 light:text-slate-900">Top products by stock value at cost</h2>
          <HorizontalBarChart data={topProductsByValue} color={VIZ.blue} />
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 glass">
        {products.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title={q ? "No products match your search" : "No products yet"}
            description={q ? "Try a different search term, or clear it to see everything." : "Add products to track stock levels, value and reorder points."}
            action={q ? { href: "/dashboard/inventory", label: "Clear search", variant: "secondary" } : { href: "/dashboard/inventory/new", label: "New product" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] light:border-slate-200 text-left text-slate-500">
                  <th className="px-5 py-3 font-medium">SKU</th>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Unit price</th>
                  <th className="px-5 py-3 font-medium">{viewBranch ? `Stock at ${viewBranch.name}` : "Stock"}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="px-5 py-3 tabular-nums text-xs text-slate-400 light:text-slate-500">{product.sku}</td>
                    <td className="px-5 py-3">
                      <Link
                        href={`/dashboard/inventory/${product.id}`}
                        className="font-semibold text-slate-50 light:text-slate-900 hover:text-blue-400"
                      >
                        {product.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 tabular-nums text-slate-300 light:text-slate-600">
                      {/* Exact price, per kg or litre for weighed products. */}
                      {formatCurrency(product.unitPrice)}
                      {product.unit !== "EACH" && <span className="text-slate-500"> / {product.unit === "KG" ? "kg" : "L"}</span>}
                    </td>
                    <td className="px-5 py-3">
                      {product.low ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 text-xs tabular-nums text-red-400 light:text-red-700">
                          {formatQty(product.qty, product.unit)} low
                        </span>
                      ) : (
                        <span className="tabular-nums text-slate-300 light:text-slate-600">{formatQty(product.qty, product.unit)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-white/[0.06] light:border-slate-200 px-5 py-3">
            <p className="text-sm text-slate-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={inventoryHref(page - 1, q)}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-300 light:text-slate-600 transition-colors hover:bg-white/5"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Link>
              ) : (
                <span className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-700 light:text-slate-300">
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={inventoryHref(page + 1, q)}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-300 light:text-slate-600 transition-colors hover:bg-white/5"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Link>
              ) : (
                <span className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-700 light:text-slate-300">
                  Next
                  <ChevronRight className="h-4 w-4" />
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
