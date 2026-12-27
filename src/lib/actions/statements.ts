"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { customerStatementPdf } from "@/lib/customer-statement";
import { sendEmailForCompany } from "@/lib/email-for-company";
import { escapeHtml } from "@/lib/invoice-rules";
import { formatCurrency } from "@/lib/utils";

const PAGE = "/dashboard/invoicing/owed";

/** Emails the statement and notes it in the customer's history. */
export async function emailStatement(customerId: string) {
  const session = await verifySession();
  const pdf = await customerStatementPdf(session.companyId, customerId);
  if (!pdf) redirect(PAGE);
  const { customer, aged } = pdf.statement;
  const say = (k: string, v: string): never => redirect(`${PAGE}?${k}=${encodeURIComponent(v)}`);
  if (!customer.email) return say("why", `${customer.name} has no email address. Add it on the customer first.`);
  const late = aged ? aged.total - aged.current : 0;
  try {
    await sendEmailForCompany(session.companyId, {
      to: customer.email,
      subject: `Your statement from ${customer.companyRef.name}`,
      html: `<p>Hello ${escapeHtml(customer.name)},</p><p>Your statement is attached. ${aged ? `The open balance is ${formatCurrency(aged.total)}${late > 0 ? `, of which ${formatCurrency(late)} is past its due date` : ""}.` : "Nothing is open, thank you."}</p><p>If something doesn't look right, please reply to this email. Already paid? Then you can ignore this.</p><p>Kind regards,<br>${escapeHtml(customer.companyRef.name)}</p>`,
      attachments: [{ filename: pdf.filename, content: Buffer.from(pdf.bytes) }],
    });
  } catch (err) {
    console.error(`[statements] send failed for customer ${customerId}:`, err);
    return say("why", "The email could not be sent. Check the email settings under Integrations, or download the PDF and send it yourself.");
  }
  await db.crmActivity.create({ data: { type: "NOTE", body: `Statement emailed to ${customer.email}${aged ? `, ${formatCurrency(aged.total)} open` : ""}.`, companyId: session.companyId, customerId, authorId: session.userId } });
  revalidatePath(PAGE);
  return say("sent", customer.name);
}
