import "server-only";
import { db } from "@/lib/db";
import { getBranchContext } from "@/lib/branches";
import { customerScope } from "@/lib/crm-access";
import { balanceDue } from "@/lib/invoice-rules";
import { MODULES, moduleOfPath, type ModuleKey } from "@/lib/role-access";
import { formatCurrency, formatDate } from "@/lib/utils";

/** A record page: /dashboard/<module>/<id>. Ids are cuids, so /new and the
 * like never match. */
const RECORD = /^\/dashboard\/([a-z]+)\/(c[a-z0-9]{20,})(?:\/|$)/;

/**
 * What the user has open, as a few lines for the assistant, so "this invoice"
 * or "this customer" means the one on screen. The address comes from the
 * browser, so every lookup is limited to the company, the member's branch
 * and the modules their role opens; anything else adds nothing.
 */
export async function describeOpenPage(companyId: string, path: string | null, can: (key: ModuleKey) => boolean): Promise<string | null> {
  if (!path || path.length > 200) return null;
  const key = moduleOfPath(path);
  if (!key) return path === "/dashboard" ? "The user is on the Dashboard." : null;
  if (key === "assistant" || !can(key)) return null;
  const page = `The user has the ${MODULES.find((m) => m.key === key)!.label} page open.`;

  const id = path.match(RECORD)?.[2];
  if (!id) return page;
  const record = await describeRecord(companyId, key, id);
  return record ? `${page} On screen is ${record} When they say "this" or "it", they mean this record.` : page;
}

async function describeRecord(companyId: string, key: ModuleKey, id: string): Promise<string | null> {
  const { viewBranchId } = await getBranchContext();
  const where = { id, companyId };
  const inBranch = viewBranchId ? { branchId: viewBranchId } : {};
  switch (key) {
    case "crm": {
      const c = await db.customer.findFirst({ where: { ...where, ...(await customerScope()) }, select: { id: true, name: true, status: true, leadScore: true } });
      return c && `customer "${c.name}" (id ${c.id}, status ${c.status}, lead score ${c.leadScore} of 100).`;
    }
    case "invoicing": {
      const i = await db.invoice.findFirst({
        where: { ...where, ...inBranch },
        select: { id: true, invoiceNumber: true, status: true, totalAmount: true, amountPaid: true, amountCredited: true, dueDate: true, customer: { select: { id: true, name: true } } },
      });
      return i && `invoice ${i.invoiceNumber} (id ${i.id}) for customer "${i.customer.name}" (id ${i.customer.id}): status ${i.status}, total ${formatCurrency(i.totalAmount)}, still owed ${formatCurrency(balanceDue(i))}, due ${formatDate(i.dueDate)}.`;
    }
    case "sales": {
      const o = await db.order.findFirst({
        where: { ...where, ...inBranch },
        select: { orderNumber: true, status: true, totalAmount: true, createdAt: true, customer: { select: { id: true, name: true } } },
      });
      return o && `order ${o.orderNumber} from customer "${o.customer.name}" (id ${o.customer.id}): status ${o.status}, total ${formatCurrency(o.totalAmount)}, placed ${formatDate(o.createdAt)}.`;
    }
    case "inventory": {
      const p = await db.product.findFirst({
        where,
        select: { name: true, sku: true, unit: true, stockQty: true, reorderLevel: true, unitPrice: true, branchStock: viewBranchId ? { where: { branchId: viewBranchId }, select: { quantity: true } } : false },
      });
      if (!p) return null;
      const stock = viewBranchId ? `${p.branchStock?.[0]?.quantity ?? 0} in stock at this branch` : `${p.stockQty} in stock across all branches`;
      return `product "${p.name}" (SKU ${p.sku}): ${stock}, counted in ${p.unit}, reorder level ${p.reorderLevel}, price ${formatCurrency(p.unitPrice)}.`;
    }
    case "support": {
      const t = await db.ticket.findFirst({ where, select: { id: true, subject: true, status: true, priority: true, customer: { select: { name: true } } } });
      return t && `ticket "${t.subject}" (id ${t.id}) from customer "${t.customer.name}": status ${t.status}, priority ${t.priority}.`;
    }
    case "projects": {
      const p = await db.project.findFirst({ where, select: { id: true, name: true, status: true, dueDate: true } });
      return p && `project "${p.name}" (id ${p.id}): status ${p.status}${p.dueDate ? `, due ${formatDate(p.dueDate)}` : ""}.`;
    }
    default:
      return null;
  }
}
