import { notFound } from "next/navigation";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { saveEmployeeTax } from "@/lib/actions/sars";
import { openSecret } from "@/lib/secret-box";
import { toDateInputValue } from "@/lib/utils";
import { PageFrame, Panel } from "@/components/finance/frame";
import { EmployeeTaxForm } from "@/components/payroll/tax-forms";

export const metadata = { title: "Tax details" };

export default async function EmployeeTaxPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ next?: string }> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const { id } = await params;
  const { next } = await searchParams;
  const e = await db.employee.findFirst({ where: { id, companyId, ...(await lockedWhere()) }, select: { name: true, taxInfo: true } });
  if (!e) notFound();
  const t = e.taxInfo;
  const end = (v: string | null | undefined) => (v ? (openSecret(v)?.slice(-3) ?? "...") : null);
  const words = e.name.trim().split(/\s+/);
  const back = next === "sars" ? { href: "/dashboard/payroll/sars", label: "Back to SARS" } : { href: `/dashboard/hr/${id}`, label: `Back to ${e.name}` };
  return (
    <PageFrame narrow back={back} title={`Tax details of ${e.name}`} lead="SARS wants these on the yearly IRP5. The id, passport and account numbers are stored encrypted, and only their last 3 characters are shown here.">
      <Panel>
        <EmployeeTaxForm
          action={saveEmployeeTax.bind(null, id)}
          next={next === "sars" ? "sars" : undefined}
          v={{
            firstNames: t?.firstNames ?? words.slice(0, -1).join(" "),
            surname: t?.surname ?? (words.length > 1 ? words.at(-1) : ""),
            idEnd: end(t?.idNumber),
            passportEnd: end(t?.passportNumber),
            passportCountry: t?.passportCountry,
            birthDate: t?.birthDate ? toDateInputValue(t.birthDate) : "",
            taxNumber: t?.taxNumber,
            phone: t?.phone,
            street: t?.street,
            suburb: t?.suburb,
            city: t?.city,
            postalCode: t?.postalCode,
            bankType: t?.bankType ?? 0,
            accountEnd: end(t?.bankAccount),
            bankBranch: t?.bankBranch,
          }}
        />
      </Panel>
    </PageFrame>
  );
}
