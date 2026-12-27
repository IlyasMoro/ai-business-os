import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { BILL_STATUS_LABEL, billBalance, billStatus, orderDifference } from "@/lib/bill-rules";
import { PAYMENT_METHODS } from "@/lib/invoice-rules";
import { dateInputDaysFromNow, formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";
import { deleteBill, payBill, removeBillPayment, updateBill } from "@/lib/actions/bills";
import { DocumentsSection } from "@/components/documents/documents-section";
import { TotalAndVat } from "@/components/finance/bill-form";
import { link, Notice, PageFrame } from "@/components/finance/frame";
import { Badge } from "@/components/ui-dark/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui-dark/card";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { Input, Label, Select, Textarea } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { BILL_TONE } from "@/components/finance/bill-tone";

export const metadata = { title: "Supplier bill" };

export default async function BillPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ why?: string; saved?: string; paid?: string }> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const { id } = await params;
  const { why, saved, paid } = await searchParams;
  const [bill, company, documents] = await Promise.all([
    db.supplierBill.findFirst({
      where: { id, companyId },
      include: { supplier: { select: { id: true, name: true } }, purchaseOrder: { select: { id: true, poNumber: true, totalAmount: true } }, payments: { orderBy: { paidAt: "asc" } }, branch: { select: { name: true } } },
    }),
    db.company.findUnique({ where: { id: companyId }, select: { defaultTaxRate: true } }),
    db.document.findMany({ where: { companyId, entityType: "SUPPLIER_BILL", entityId: id }, select: { id: true, filename: true, size: true, mimeType: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ]);
  if (!bill) notFound();

  const status = billStatus(bill);
  const balance = billBalance(bill);
  const gap = bill.purchaseOrder ? orderDifference(bill.totalAmount, bill.taxAmount, bill.purchaseOrder.totalAmount) : 0;
  const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.id === m)?.label ?? m;

  return (
    <PageFrame
      back={{ href: "/dashboard/accounting/bills", label: "Back to supplier bills" }}
      title={
        <span className="flex flex-wrap items-center gap-3">
          <span>
            <span className="tabular-nums">{bill.billNumber}</span>
            <span className="text-slate-500"> · </span>
            <Link href={`/dashboard/procurement/suppliers/${bill.supplier.id}`} className="hover:text-blue-400">
              {bill.supplier.name}
            </Link>
          </span>
          <Badge tone={BILL_TONE[status]}>{BILL_STATUS_LABEL[status]}</Badge>
        </span>
      }
      lead={
        <>
          {bill.category}, dated {formatDate(bill.issueDate)}, pay before {formatDate(bill.dueDate)}
          {bill.branch && `, ${bill.branch.name}`}
          {bill.purchaseOrder && (
            <>
              {", from "}
              <Link href={`/dashboard/procurement/${bill.purchaseOrder.id}`} className={link}>
                {bill.purchaseOrder.poNumber}
              </Link>
            </>
          )}
        </>
      }
      actions={!bill.purchaseOrderId && bill.amountPaid === 0 && <DeleteButton action={deleteBill.bind(null, bill.id)} confirmMessage="Delete this bill and its expense in Accounting?" />}
    >
      {why && <Notice tone="bad">{why}</Notice>}
      {saved && <Notice tone="good">Saved.</Notice>}
      {paid && <Notice tone="good">Payment of {paid} recorded.</Notice>}
      {gap !== 0 && (
        <Notice tone="warn">
          This bill is {formatCurrency(Math.abs(gap))} {gap > 0 ? "more" : "less"} than {bill.purchaseOrder!.poNumber}, which was {formatCurrency(bill.purchaseOrder!.totalAmount)}. Check with the supplier before you pay.
        </Notice>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5 [&>*]:min-w-0">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{balance > 0 ? "Pay this bill" : "Paid in full"}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              {(
                [
                  ["Total", bill.totalAmount],
                  ["VAT in it", bill.taxAmount],
                  ["Paid", bill.amountPaid],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="tabular-nums text-slate-300 light:text-slate-700">{formatCurrency(value)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t border-white/[0.09] pt-2 font-semibold light:border-slate-200">
                <dt className="text-slate-50 light:text-slate-900">Still to pay</dt>
                <dd className="tabular-nums text-amber-400 light:text-amber-800">{formatCurrency(balance)}</dd>
              </div>
            </dl>

            {balance > 0 && (
              <form action={payBill.bind(null, bill.id)} className="mt-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="amount">Amount</Label>
                    <Input id="amount" name="amount" type="number" inputMode="decimal" step="0.01" min="0.01" max={balance} defaultValue={balance} required />
                  </div>
                  <div>
                    <Label htmlFor="paidAt">Paid on</Label>
                    <Input id="paidAt" name="paidAt" type="date" defaultValue={dateInputDaysFromNow(0)} required />
                  </div>
                  <div>
                    <Label htmlFor="method">How</Label>
                    <Select id="method" name="method" defaultValue="BANK_TRANSFER">
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="payReference">Reference</Label>
                    <Input id="payReference" name="reference" maxLength={100} />
                  </div>
                </div>
                <SubmitButton pendingText="Saving...">Record payment</SubmitButton>
                <p className="text-xs text-slate-500">This records what you paid. The money itself you send from your bank.</p>
              </form>
            )}

            {bill.payments.length > 0 && (
              <ul className="mt-6 divide-y divide-white/[0.06] border-t border-white/[0.06] text-sm light:divide-slate-200 light:border-slate-200">
                {bill.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 text-slate-400 light:text-slate-500">
                      <span className="tabular-nums text-slate-200 light:text-slate-800">{formatCurrency(p.amount)}</span> on {formatDate(p.paidAt)}, {methodLabel(p.method).toLowerCase()}
                      {p.reference && `, ${p.reference}`}
                    </span>
                    <DeleteButton action={removeBillPayment.bind(null, bill.id, p.id)} confirmMessage="Take this payment out?" label="" />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>What the supplier&apos;s invoice says</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={updateBill.bind(null, bill.id)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="reference">Their invoice number</Label>
                  <Input id="reference" name="reference" maxLength={100} defaultValue={bill.reference ?? ""} />
                </div>
                <div>
                  <Label htmlFor="issueDate">Date on the bill</Label>
                  <Input id="issueDate" name="issueDate" type="date" required defaultValue={toDateInputValue(bill.issueDate)} />
                </div>
                <div>
                  <Label htmlFor="dueDate">Pay before</Label>
                  <Input id="dueDate" name="dueDate" type="date" required defaultValue={toDateInputValue(bill.dueDate)} />
                </div>
                <div className="hidden sm:block" />
                <TotalAndVat rate={company?.defaultTaxRate ?? 0} total={bill.totalAmount.toFixed(2)} tax={bill.taxAmount.toFixed(2)} locked={bill.amountPaid > 0} />
              </div>
              <div>
                <Label htmlFor="note">Note</Label>
                <Textarea id="note" name="note" rows={2} maxLength={500} defaultValue={bill.note ?? ""} />
              </div>
              <SubmitButton variant="secondary" pendingText="Saving...">
                Save changes
              </SubmitButton>
              {bill.purchaseOrder && <p className="text-xs text-slate-500">The delivery made this bill from the order. Fill in the supplier&apos;s own number, VAT and total when their invoice arrives.</p>}
            </form>
          </CardContent>
        </Card>
      </div>

      <DocumentsSection entityType="SUPPLIER_BILL" entityId={bill.id} redirectPath={`/dashboard/accounting/bills/${bill.id}`} documents={documents} />
    </PageFrame>
  );
}
