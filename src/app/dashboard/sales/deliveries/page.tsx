import Link from "next/link";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import type { Prisma } from "@/generated/prisma/client";
import { DELIVERY_LABEL, DELIVERY_TONE, leftToDeliver } from "@/lib/delivery-rules";
import { formatDate } from "@/lib/utils";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { bodyRow, headRow, link, PageFrame, Panel, strong, td, th } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Badge } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { fieldStyles } from "@/components/ui-dark/input";
import { Pagination } from "@/components/ui/pagination";
import { Search, Truck } from "@/components/ui/icons";

export const metadata = { title: "Deliveries" };

export default async function DeliveriesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { companyId } = await verifySession();
  const { q, page: rawPage } = await searchParams;
  const page = parsePage(rawPage);
  const inBranch = await branchWhere();
  const like = { contains: q, mode: "insensitive" as const };
  const where: Prisma.DeliveryNoteWhereInput = { companyId, ...inBranch, ...(q && { OR: [{ noteNumber: like }, { driverName: like }, { signedBy: like }, { order: { orderNumber: like } }, { order: { customer: { name: like } } }] }) };
  const [notes, count, confirmed] = await Promise.all([
    db.deliveryNote.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: { id: true, noteNumber: true, status: true, createdAt: true, driverName: true, signedBy: true, signedAt: true, order: { select: { id: true, orderNumber: true, customer: { select: { name: true } } } } } }),
    db.deliveryNote.count({ where }),
    db.order.findMany({ where: { companyId, ...inBranch, status: "CONFIRMED" }, orderBy: { createdAt: "asc" }, take: 200, select: { id: true, orderNumber: true, createdAt: true, customer: { select: { name: true } }, items: { select: { productId: true, quantity: true } }, deliveries: { select: { status: true, items: { select: { productId: true, quantity: true, delivered: true } } } } } }),
  ]);
  const waiting = confirmed.filter((o) => [...leftToDeliver(o.items, o.deliveries).values()].some((n) => n > 0));

  return (
    <PageFrame title="Sales" tabs={<SectionTabs section="Sales" />}>
      {!q && waiting.length > 0 && (
        <Panel>
          <h2 className={`px-5 pt-5 text-sm ${strong}`}>Confirmed orders waiting to go out</h2>
          <ul className="mt-2 divide-y divide-white/[0.06] light:divide-slate-200">
            {waiting.slice(0, 8).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <Link href={`/dashboard/sales/${o.id}`} className={`tabular-nums ${strong} hover:text-blue-400`}>
                    {o.orderNumber}
                  </Link>
                  <p className="break-words text-slate-500">
                    {o.customer.name}, {formatDate(o.createdAt)}
                  </p>
                </div>
                <Link href={`/dashboard/sales/deliveries/new?order=${o.id}`} className={buttonStyles("secondary", "sm", "shrink-0 whitespace-nowrap")}>
                  Make a note
                </Link>
              </li>
            ))}
          </ul>
          {waiting.length > 8 && <p className="px-5 pb-4 text-sm text-slate-500">And {waiting.length - 8} more under Orders.</p>}
        </Panel>
      )}
      <Panel>
        <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className={`text-sm ${strong}`}>Delivery notes</h2>
          <form method="GET" className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input type="search" name="q" autoComplete="off" aria-label="Search deliveries" placeholder="Number, customer, driver..." defaultValue={q} className={fieldStyles("pl-9")} />
          </form>
        </div>
        {notes.length === 0 ? (
          <EmptyState icon={Truck} title={q ? "No deliveries match your search" : "No deliveries yet"} description={q ? "Try the customer's name or the order number." : "Open a confirmed order and make a delivery note. Your customer signs on the driver's phone."} action={q ? { href: "/dashboard/sales/deliveries", label: "Clear search", variant: "secondary" } : { href: "/dashboard/sales", label: "Go to orders" }} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={headRow}>
                  <th className={th}>Note</th>
                  <th className={th}>Customer</th>
                  <th className={th}>Order</th>
                  <th className={th}>Status</th>
                  <th className={th}>Driver</th>
                  <th className={th}>Signed by</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n) => (
                  <tr key={n.id} className={bodyRow}>
                    <td className="px-5 py-3">
                      <Link href={`/dashboard/sales/deliveries/${n.id}`} className={`tabular-nums ${strong} hover:text-blue-400`}>
                        {n.noteNumber}
                      </Link>
                      <span className="block whitespace-nowrap text-xs text-slate-500">{formatDate(n.createdAt)}</span>
                    </td>
                    <td className={td}>{n.order.customer.name}</td>
                    <td className={td}>
                      <Link href={`/dashboard/sales/${n.order.id}`} className={`tabular-nums ${link}`}>
                        {n.order.orderNumber}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <Badge tone={DELIVERY_TONE[n.status]}>{DELIVERY_LABEL[n.status]}</Badge>
                    </td>
                    <td className={td}>{n.driverName ?? "Not filled in"}</td>
                    <td className={td}>
                      {n.signedBy ?? "Not yet"}
                      {n.signedBy && n.signedAt && <span className="block text-xs">{formatDate(n.signedAt)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={Math.ceil(count / PAGE_SIZE)} basePath="/dashboard/sales/deliveries" query={q ? { q } : {}} />
      </Panel>
    </PageFrame>
  );
}
