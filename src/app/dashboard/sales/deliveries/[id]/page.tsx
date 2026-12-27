import Link from "next/link";
import { notFound } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { deleteDeliveryNote, emailDeliveryNote, updateDeliveryNote } from "@/lib/actions/deliveries";
import { deliveryMoment } from "@/lib/delivery-pdf";
import { DELIVERY_LABEL, DELIVERY_TONE } from "@/lib/delivery-rules";
import { formatQty } from "@/lib/quantity";
import { bodyRow, headRow, link, Notice, PageFrame, Panel, strong, td, tdNum, th, thNum } from "@/components/finance/frame";
import { DeliveryDetails } from "@/components/sales/delivery-form";
import { Badge } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { CopyField } from "@/components/ui-dark/copy-field";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { SubmitButton } from "@/components/ui-dark/submit-button";

export const metadata = { title: "Delivery note" };

export default async function DeliveryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ why?: string; sent?: string }> }) {
  const { companyId } = await verifySession();
  const { id } = await params;
  const { why, sent } = await searchParams;
  const n = await db.deliveryNote.findFirst({
    where: { id, companyId, ...(await lockedWhere()) },
    include: { items: { include: { product: { select: { name: true, sku: true, unit: true } } }, orderBy: { product: { name: "asc" } } }, order: { select: { id: true, orderNumber: true, customer: { select: { id: true, name: true } } } } },
  });
  if (!n) notFound();
  const open = n.status === "READY" || n.status === "ON_ROAD";
  const url = `${process.env.APP_BASE_URL ?? ""}/d/${n.publicToken}`;
  const share = `https://wa.me/?text=${encodeURIComponent(`${n.noteNumber} for ${n.order.customer.name}${n.address ? `, ${n.address.replace(/\s+/g, " ")}` : ""}\n${url}`)}`;

  return (
    <PageFrame
      back={{ href: "/dashboard/sales/deliveries", label: "Back to deliveries" }}
      title={
        <span className="flex flex-wrap items-center gap-3">
          <span className="tabular-nums">{n.noteNumber}</span>
          <Badge tone={DELIVERY_TONE[n.status]}>{DELIVERY_LABEL[n.status]}</Badge>
        </span>
      }
      lead={
        <>
          <Link href={`/dashboard/crm/${n.order.customer.id}`} className={link}>
            {n.order.customer.name}
          </Link>
          , order{" "}
          <Link href={`/dashboard/sales/${n.order.id}`} className={`tabular-nums ${link}`}>
            {n.order.orderNumber}
          </Link>
        </>
      }
      actions={
        <>
          <a href={`/api/deliveries/${n.id}/pdf`} target="_blank" rel="noreferrer" className={buttonStyles("secondary")}>
            PDF
          </a>
          <form action={emailDeliveryNote.bind(null, n.id)}>
            <SubmitButton variant="secondary" pendingText="Sending...">
              Email to customer
            </SubmitButton>
          </form>
          {n.status !== "DELIVERED" && <DeleteButton action={deleteDeliveryNote.bind(null, n.id)} confirmMessage="Delete this delivery note? The driver's link stops working." />}
        </>
      }
    >
      {why && <Notice tone="bad">{why}</Notice>}
      {sent && <Notice tone="good">Sent to {sent}.</Notice>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={headRow}>
                  <th className={th}>Product</th>
                  <th className={thNum}>Sent</th>
                  <th className={thNum}>Received</th>
                </tr>
              </thead>
              <tbody>
                {n.items.map((i) => (
                  <tr key={i.id} className={bodyRow}>
                    <td className="px-5 py-3">
                      <span className={strong}>{i.product.name}</span>
                      <span className="block text-xs text-slate-500">{i.product.sku}</span>
                    </td>
                    <td className={tdNum}>{formatQty(i.quantity, i.product.unit)}</td>
                    <td className={i.delivered !== null && i.delivered < i.quantity ? `${tdNum} !text-amber-300 light:!text-amber-800` : tdNum}>{i.delivered === null ? "Not yet" : formatQty(i.delivered, i.product.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        {open ? (
          <Panel className="p-5">
            <h2 className={`text-sm ${strong}`}>For the driver</h2>
            <p className="mt-1 text-sm text-slate-500">This link opens on any phone, without a sign in. It shows this delivery only, no prices.</p>
            <div className="mt-4">
              <CopyField label="Link for the driver" value={url} />
            </div>
            <a href={share} target="_blank" rel="noreferrer" className={buttonStyles("primary", "md", "mt-3 w-full justify-center")}>
              Send by WhatsApp
            </a>
          </Panel>
        ) : (
          <Panel className="p-5">
            <h2 className={`text-sm ${strong}`}>{n.status === "DELIVERED" ? "Received by" : "Not delivered"}</h2>
            {n.signature && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:image/png;base64,${Buffer.from(n.signature).toString("base64")}`} alt={`Signature of ${n.signedBy}`} className="mt-3 w-full max-w-xs rounded-md border border-slate-200 bg-white" />
            )}
            {n.signedBy && <p className={`mt-3 ${strong}`}>{n.signedBy}</p>}
            {n.signedAt && (
              <p className="text-sm text-slate-500">
                {deliveryMoment(n.signedAt)}
                {n.signedDevice && `, ${n.signedDevice}`}
              </p>
            )}
            {n.remark && <p className="mt-3 break-words text-sm text-amber-300 light:text-amber-800">{n.remark}</p>}
            {n.status === "FAILED" && <p className="mt-3 text-sm text-slate-500">The goods are free again for a new delivery note on the order.</p>}
          </Panel>
        )}
      </div>

      <Panel className="p-5">
        {open ? (
          <form action={updateDeliveryNote.bind(null, n.id)} className="space-y-4">
            <DeliveryDetails values={n} />
            <SubmitButton variant="secondary" pendingText="Saving...">
              Save
            </SubmitButton>
          </form>
        ) : (
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {([["Address", n.address], ["Phone", n.phone], ["Driver", n.driverName], ["Note", n.note]] as const).map(([k, v]) => (
              <div key={k}>
                <dt className="text-slate-500">{k}</dt>
                <dd className={`mt-0.5 whitespace-pre-line break-words ${td.replace("px-5 py-3 ", "")}`}>{v ?? "Not filled in"}</dd>
              </div>
            ))}
          </dl>
        )}
      </Panel>
    </PageFrame>
  );
}
