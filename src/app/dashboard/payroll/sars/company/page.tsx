import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { saveEmployerTax } from "@/lib/actions/sars";
import { PageFrame, Panel } from "@/components/finance/frame";
import { EmployerTaxForm } from "@/components/payroll/tax-forms";

export const metadata = { title: "Your business at SARS" };

export default async function EmployerPage() {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const v = await db.employerTaxInfo.findUnique({ where: { companyId } });
  return (
    <PageFrame narrow back={{ href: "/dashboard/payroll/sars", label: "Back to SARS" }} title="Your business at SARS" lead="You find these numbers on your SARS registration letter or in eFiling. Fill in what you know, the rest can wait.">
      <Panel>
        <EmployerTaxForm action={saveEmployerTax} v={v} />
      </Panel>
    </PageFrame>
  );
}
