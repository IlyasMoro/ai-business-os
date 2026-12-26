"use server";

import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { removeCompanies } from "@/lib/company-removal";
import { db } from "@/lib/db";

export async function deleteCompany(companyId: string, formData: FormData) {
  await requirePlatformAdmin();

  const company = await db.company.findUnique({ where: { id: companyId }, select: { name: true } });
  if (!company) {
    redirect("/dashboard/admin");
  }

  const confirmation = formData.get("confirmCompanyName");
  if (confirmation !== company.name) {
    redirect(`/dashboard/admin/${companyId}?error=confirm`);
  }

  // With the company goes its whole history, the one time the audit log lets go.
  await db.$transaction((tx) => removeCompanies(tx, [companyId]), { timeout: 60_000 });

  redirect("/dashboard/admin?deleted=1");
}
