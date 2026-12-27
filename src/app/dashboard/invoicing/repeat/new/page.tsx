import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchPicker, lockedWhere } from "@/lib/branches";
import { dateInputDaysFromNow } from "@/lib/utils";
import { PageFrame, Panel } from "@/components/finance/frame";
import { RepeatForm } from "@/components/finance/repeat-form";

export const metadata = { title: "New repeat invoice" };

/** Empty, or filled in from an invoice that should come back (?from=). */
export default async function NewRepeatPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { companyId } = await verifySession();
  const { from } = await searchParams;
  const [customers, products, company, branches, source] = await Promise.all([
    db.customer.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.product.findMany({ where: { companyId }, select: { id: true, name: true, unitPrice: true }, orderBy: { name: "asc" } }),
    db.company.findUnique({ where: { id: companyId }, select: { defaultTaxRate: true } }),
    branchPicker(),
    from ? db.invoice.findFirst({ where: { id: from, companyId, ...(await lockedWhere()) }, include: { lineItems: true } }) : null,
  ]);
  const days = source ? Math.round((source.dueDate.getTime() - source.issueDate.getTime()) / 86_400_000) : 30;
  return (
    <PageFrame narrow back={{ href: "/dashboard/invoicing/repeat", label: "Back to repeat invoices" }} title="New repeat invoice" lead={source ? `Filled in from ${source.invoiceNumber}.` : "Set it up once. AIBOS makes the invoice each time."}>
      <Panel className="p-6">
        <RepeatForm
          id={null}
          customers={customers}
          products={products}
          branches={branches}
          defaults={{ customerId: source?.customerId ?? "", every: "MONTH", nextDate: dateInputDaysFromNow(source ? 30 : 0), endDate: "", dueDays: Math.min(365, Math.max(0, days)), taxRate: source?.taxRate ?? company?.defaultTaxRate ?? 0, autoSend: false, note: "", lines: source?.lineItems ?? [] }}
        />
      </Panel>
    </PageFrame>
  );
}
