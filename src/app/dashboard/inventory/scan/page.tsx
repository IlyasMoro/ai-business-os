import { hasRole, verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import { PageFrame } from "@/components/finance/frame";
import { StockScan } from "@/components/scan/stock-scan";

export const metadata = { title: "Scan" };

export default async function ScanPage() {
  const session = await verifySession();
  const { companyId } = session;
  const { branchId } = await branchWhere();
  const branch = await db.branch.findFirstOrThrow({ where: { companyId, active: true, ...(branchId && { id: branchId }) }, orderBy: [{ isMain: "desc" }, { name: "asc" }], select: { id: true, name: true } });
  const products = await db.product.findMany({ where: { companyId }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, barcode: true, unit: true, unitPrice: true, trackingMode: true, branchStock: { where: { branchId: branch.id }, select: { quantity: true } } } });
  return (
    <PageFrame back={{ href: "/dashboard/inventory", label: "Back to inventory" }} title="Scan" lead="Hold the barcode in front of the camera. A hand scanner works too.">
      <div className="mt-6">
        <StockScan branch={branch} canCount={hasRole(session, ["OWNER", "ADMIN"])} products={products.map(({ branchStock, ...p }) => ({ ...p, stock: branchStock[0]?.quantity ?? 0 }))} />
      </div>
    </PageFrame>
  );
}
