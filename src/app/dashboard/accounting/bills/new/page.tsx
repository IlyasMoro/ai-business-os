import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchPicker } from "@/lib/branches";
import { dateInputDaysFromNow } from "@/lib/utils";
import { PageFrame, Panel } from "@/components/finance/frame";
import { BillForm } from "@/components/finance/bill-form";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Truck } from "@/components/ui/icons";

export const metadata = { title: "New supplier bill" };

const COMMON = ["Rent", "Electricity", "Water", "Internet and phone", "Transport", "Fuel", "Insurance", "Repairs", "Cleaning", "Packaging", "Advertising", "Accounting fees"];

export default async function NewBillPage({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const { supplier } = await searchParams;
  const [suppliers, used, company, branches] = await Promise.all([
    db.supplier.findMany({ where: { companyId }, select: { id: true, name: true, paymentDays: true }, orderBy: { name: "asc" } }),
    db.transaction.findMany({ where: { companyId, type: "EXPENSE", purchaseOrderId: null, NOT: { id: { startsWith: "payroll-" } } }, distinct: ["category"], select: { category: true }, take: 100 }),
    db.company.findUnique({ where: { id: companyId }, select: { defaultTaxRate: true } }),
    branchPicker(),
  ]);
  return (
    <PageFrame narrow back={{ href: "/dashboard/accounting/bills", label: "Back to supplier bills" }} title="New supplier bill" lead="For rent, electricity and other costs. Bills for stock appear by themselves when you receive a purchase order.">
      <Panel className="p-6">
        {suppliers.length === 0 ? (
          <EmptyState icon={Truck} title="Add a supplier first" description="A bill always belongs to a supplier, such as your landlord or Eskom." action={{ href: "/dashboard/procurement/suppliers", label: "Add a supplier" }} />
        ) : (
          <BillForm
            suppliers={suppliers}
            categories={[...new Set([...used.map((u) => u.category), ...COMMON])]}
            branches={branches}
            today={dateInputDaysFromNow(0)}
            rate={company?.defaultTaxRate ?? 0}
            supplierId={suppliers.some((s) => s.id === supplier) ? supplier : ""}
          />
        )}
      </Panel>
    </PageFrame>
  );
}
