import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";
import { sendPurchaseOrderEmail } from "@/lib/actions/procurement";
import { buttonStyles } from "@/components/ui-dark/button";
import { notFound } from "next/navigation";
import { verifySession, hasRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui-dark/card";
import { StatusBadge } from "@/components/ui-dark/badge";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PurchaseOrderItemForm } from "@/components/procurement/purchase-order-item-form";
import { PurchaseOrderStatusForm } from "@/components/procurement/purchase-order-status-form";
import { deletePurchaseOrder, removePurchaseOrderItem, undoPurchaseOrderReceipt } from "@/lib/actions/procurement";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { canDeletePo, canEditPoLines } from "@/lib/po-rules";
import { EdiSendButton } from "@/components/edi/edi-send-button";
import { BackButton } from "@/components/ui-dark/back-button";
import { BranchTag } from "@/components/layout/branch-tag";
import { formatQty } from "@/lib/quantity";

export const metadata = { title: "Purchase order" };

const statusTone = {
  DRAFT: "slate",
  ORDERED: "blue",
  RECEIVED: "green",
  CANCELLED: "red",
} as const;

export default async function PurchaseOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; why?: string; sent?: string }>;
}) {
  const { id } = await params;
  const { error, why, sent } = await searchParams;
  const session = await verifySession();

  const purchaseOrder = await db.purchaseOrder.findUnique({
    where: { id, companyId: session.companyId, ...(await lockedWhere()) },
    include: {
      branch: { select: { name: true } },
      supplier: true,
      bill: { select: { id: true, billNumber: true } },
      items: { include: { product: true } },
    },
  });

  if (!purchaseOrder) notFound();

  const products = await db.product.findMany({
    where: { companyId: session.companyId },
    select: { id: true, name: true, sku: true, cost: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <BackButton href="/dashboard/procurement" label="Back to purchase orders" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">
                <span className="tabular-nums">{purchaseOrder.poNumber}</span>
                <span className="text-slate-500"> · </span>
                {purchaseOrder.supplier.name}
              </h1>
              <StatusBadge status={purchaseOrder.status} tone={statusTone[purchaseOrder.status]} />
              <BranchTag name={purchaseOrder.branch?.name} />
            </div>
            <p className="mt-1 text-slate-400 light:text-slate-500">
              Created {formatDate(purchaseOrder.createdAt)}
              {purchaseOrder.sentAt && <> · Emailed {formatDate(purchaseOrder.sentAt)}</>}
              {purchaseOrder.expectedDate && (
                <> · Expected {formatDate(purchaseOrder.expectedDate)}</>
              )}
              {purchaseOrder.receivedAt && (
                <>
                  {" "}
                  · Received {formatDate(purchaseOrder.receivedAt)}
                  {purchaseOrder.expectedDate && (
                    <span className={purchaseOrder.receivedAt <= purchaseOrder.expectedDate ? "text-emerald-400" : "text-red-400"}>
                      {" "}
                      ({purchaseOrder.receivedAt <= purchaseOrder.expectedDate ? "on time" : "late"})
                    </span>
                  )}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {purchaseOrder.status !== "CANCELLED" && purchaseOrder.items.length > 0 && (
              <form action={sendPurchaseOrderEmail.bind(null, purchaseOrder.id)}>
                <SubmitButton variant="secondary" pendingText="Sending...">
                  {purchaseOrder.sentAt ? "Resend to supplier" : purchaseOrder.status === "DRAFT" ? "Send to supplier" : "Email to supplier"}
                </SubmitButton>
              </form>
            )}
            <a href={`/api/purchase-orders/${purchaseOrder.id}/pdf`} target="_blank" rel="noreferrer" className={buttonStyles("secondary", "sm")}>
              PDF
            </a>
            <EdiSendButton docType="850" recordId={purchaseOrder.id} supplierId={purchaseOrder.supplierId} />
            {purchaseOrder.status === "ORDERED" && purchaseOrder.items.length > 0 && purchaseOrder.items.every((i) => i.product.trackingMode === "NONE") && (
              <Link href={`/dashboard/procurement/${purchaseOrder.id}/scan`} className={buttonStyles("primary", "sm")}>
                Scan delivery
              </Link>
            )}
            {purchaseOrder.bill && hasRole(session, ["OWNER", "ADMIN"]) && (
              <Link href={`/dashboard/accounting/bills/${purchaseOrder.bill.id}`} className={buttonStyles("secondary", "sm")}>
                {purchaseOrder.bill.billNumber}
              </Link>
            )}
            {purchaseOrder.status === "ORDERED" &&
              purchaseOrder.items.some((i) => i.product.trackingMode !== "NONE") && (
                <Link
                  href={`/dashboard/procurement/${purchaseOrder.id}/receive`}
                  className="whitespace-nowrap rounded-md border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-sm font-medium text-cyan-200 hover:bg-cyan-400/20 light:border-cyan-600/30 light:bg-cyan-500/10 light:text-cyan-800 light:hover:bg-cyan-500/15"
                >
                  Receive with lots
                </Link>
              )}
            {purchaseOrder.status === "RECEIVED" ? (
              hasRole(session, ["OWNER", "ADMIN"]) && (
                <form action={undoPurchaseOrderReceipt.bind(null, purchaseOrder.id)}>
                  <SubmitButton variant="secondary" pendingText="Undoing...">
                    Undo receipt
                  </SubmitButton>
                </form>
              )
            ) : (
              <PurchaseOrderStatusForm purchaseOrderId={purchaseOrder.id} status={purchaseOrder.status} />
            )}
            {canDeletePo(purchaseOrder.status) && <DeleteButton action={deletePurchaseOrder.bind(null, purchaseOrder.id)} />}
          </div>
        </div>

        {sent && (
          <p className="mb-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
            Emailed with the PDF attached.
          </p>
        )}
        <ErrorBanner code={error} />
        {why && <p className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 light:text-red-700">{why}</p>}
        {purchaseOrder.autoCreated && purchaseOrder.status === "DRAFT" && (
          <p className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300 light:text-amber-800">
            Drafted by automation because stock ran low. Nothing is ordered until an owner or admin checks it and moves it to
            Ordered, or deletes it.
          </p>
        )}

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent>
            {purchaseOrder.items.length > 0 && (
              <ul className="mb-4 divide-y divide-white/[0.06] light:divide-slate-200">
                {purchaseOrder.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <p className="font-semibold text-slate-50 light:text-slate-900">{item.product.name}</p>
                      <p className="text-xs tabular-nums text-slate-500">
                        {formatQty(item.quantity, item.product.unit)} × {formatCurrency(item.unitCost)} ={" "}
                        {formatCurrency(item.quantity * item.unitCost)}
                      </p>
                    </div>
                    {canEditPoLines(purchaseOrder.status) && (
                      <DeleteButton
                        action={removePurchaseOrderItem.bind(null, purchaseOrder.id, item.id)}
                        confirmMessage="Remove this item?"
                        label=""
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canEditPoLines(purchaseOrder.status) ? (
              <PurchaseOrderItemForm purchaseOrderId={purchaseOrder.id} products={products} />
            ) : (
              purchaseOrder.status !== "CANCELLED" && (
                <p className="text-xs text-slate-500">
                  Lines are locked once the order is placed, so what was ordered is what arrives.
                  {purchaseOrder.status === "ORDERED" && " Move it back to draft to change them."}
                </p>
              )
            )}
            <p className="mt-4 text-right text-sm font-semibold tabular-nums text-amber-400 light:text-amber-800">
              Total: {formatCurrency(purchaseOrder.totalAmount)}
            </p>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
