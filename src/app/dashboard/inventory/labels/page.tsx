import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { PageFrame, Panel, strong } from "@/components/finance/frame";
import { Button } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Input } from "@/components/ui-dark/input";
import { Boxes } from "@/components/ui/icons";

export const metadata = { title: "Print labels" };

const SHOWN = 100;

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const like = { contains: q, mode: "insensitive" as const };
  const { companyId } = await verifySession();
  const where = { companyId, ...(q && { OR: [{ name: like }, { sku: like }, { barcode: like }] }) };
  const [count, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, orderBy: { name: "asc" }, take: SHOWN, select: { id: true, name: true, sku: true, barcode: true, unitPrice: true } }),
  ]);
  return (
    <PageFrame narrow back={{ href: "/dashboard/inventory", label: "Back to inventory" }} title="Print labels" lead="Fill in how many labels you want of each. They fit on A4 sheets with 24 labels of 70 by 37 mm. Print at 100%, without fitting to the page.">
      {(count > SHOWN || q) && (
        <form method="GET" className="mt-6">
          <Input type="search" name="q" defaultValue={q} placeholder="Find a product by name, SKU or barcode" aria-label="Find a product" />
        </form>
      )}
      <Panel>
        {products.length === 0 && q ? (
          <p className="p-5 text-sm text-slate-500">No product matches “{q}”.</p>
        ) : products.length === 0 ? (
          <EmptyState icon={Boxes} title="No products yet" description="Add products first, then print labels for them." action={{ href: "/dashboard/inventory/new", label: "New product" }} />
        ) : (
          <form action="/api/products/labels" method="POST" target="_blank">
            <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
              {products.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className={`break-words text-sm ${strong}`}>{p.name}</p>
                    <p className="text-xs tabular-nums text-slate-500">
                      {p.barcode ?? p.sku}, {formatCurrency(p.unitPrice)}
                    </p>
                  </div>
                  <Input name={p.id} type="number" min="0" max="480" step="1" placeholder="0" aria-label={`Labels for ${p.name}`} className="w-20 text-right" />
                </li>
              ))}
            </ul>
            {count > SHOWN && <p className="border-t border-white/[0.06] px-5 py-3 text-sm text-slate-500 light:border-slate-200">The first {SHOWN} of {count} are shown. Search for the others.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] p-5 light:border-slate-200">
              <label className="flex items-center gap-2 text-sm text-slate-300 light:text-slate-700">
                <input type="checkbox" name="price" defaultChecked className="h-4 w-4 accent-cyan-400" />
                Print the price
              </label>
              <Button type="submit">Make the PDF</Button>
            </div>
          </form>
        )}
      </Panel>
    </PageFrame>
  );
}
