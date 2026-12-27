import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchPicker, branchWhere } from "@/lib/branches";
import { PageFrame } from "@/components/finance/frame";
import { SellScan } from "@/components/scan/sell-scan";

export const metadata = { title: "Scan an order" };

export default async function SellScanPage() {
  const { companyId } = await verifySession();
  const { branchId } = await branchWhere();
  const [products, customers, branches] = await Promise.all([
    db.product.findMany({ where: { companyId }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, barcode: true, unit: true, unitPrice: true, stockQty: true, branchStock: { where: { branchId: branchId ?? "" }, select: { quantity: true } } } }),
    db.customer.findMany({ where: { companyId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    branchPicker(),
  ]);
  return (
    <PageFrame back={{ href: "/dashboard/sales", label: "Back to orders" }} title="Scan an order" lead="Scan what the customer takes and AIBOS makes the order.">
      <div className="mt-6">
        <SellScan customers={customers} branches={branches} products={products.map(({ branchStock, stockQty, ...p }) => ({ ...p, stock: branchId ? (branchStock[0]?.quantity ?? 0) : stockQty }))} />
      </div>
    </PageFrame>
  );
}
