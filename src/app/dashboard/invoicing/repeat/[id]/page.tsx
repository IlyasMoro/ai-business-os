import Link from "next/link";
import { notFound } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";
import { PageFrame, Panel, strong } from "@/components/finance/frame";
import { RepeatForm } from "@/components/finance/repeat-form";
import { StatusBadge } from "@/components/ui-dark/badge";

export const metadata = { title: "Repeat invoice" };

const TONE = { DRAFT: "slate", SENT: "blue", PAID: "green", OVERDUE: "red" } as const;

export default async function RepeatDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { companyId } = await verifySession();
  const { id } = await params;
  const [r, customers, products] = await Promise.all([
    db.repeatInvoice.findFirst({ where: { id, companyId, ...(await lockedWhere()) }, include: { lines: true, customer: { select: { name: true } }, invoices: { orderBy: { issueDate: "desc" }, take: 24, select: { id: true, invoiceNumber: true, issueDate: true, totalAmount: true, status: true } } } }),
    db.customer.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.product.findMany({ where: { companyId }, select: { id: true, name: true, unitPrice: true }, orderBy: { name: "asc" } }),
  ]);
  if (!r) notFound();
  return (
    <PageFrame narrow back={{ href: "/dashboard/invoicing/repeat", label: "Back to repeat invoices" }} title={r.customer.name} lead="A change here counts from the next invoice on.">
      <Panel className="p-6">
        <RepeatForm id={r.id} customers={customers} products={products} branches={null} defaults={{ customerId: r.customerId, every: r.every, nextDate: toDateInputValue(r.nextDate), endDate: r.endDate ? toDateInputValue(r.endDate) : "", dueDays: r.dueDays, taxRate: r.taxRate, autoSend: r.autoSend, note: r.note ?? "", lines: r.lines }} />
      </Panel>
      {r.invoices.length > 0 && (
        <Panel className="p-5">
          <h2 className={`text-sm ${strong}`}>Made from this</h2>
          <ul className="mt-2 divide-y divide-white/[0.06] text-sm light:divide-slate-200">
            {r.invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <Link href={`/dashboard/invoicing/${i.id}`} className={`tabular-nums ${strong} hover:text-blue-400`}>
                  {i.invoiceNumber}
                </Link>
                <span className="text-slate-500">{formatDate(i.issueDate)}</span>
                <span className="tabular-nums text-slate-300 light:text-slate-700">{formatCurrency(i.totalAmount)}</span>
                <StatusBadge status={i.status} tone={TONE[i.status]} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </PageFrame>
  );
}
