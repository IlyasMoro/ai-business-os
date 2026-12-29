"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { customersToChase, emailChase, markChased, type ToChase } from "@/lib/chase-data";
import { logWhatsApp } from "@/lib/actions/whatsapp";
import { customerScope } from "@/lib/crm-access";
import { getCurrentUser, verifySession } from "@/lib/dal";
import { db } from "@/lib/db";

const PAGE = "/dashboard/invoicing/owed";
/** One press sends at most this many, so a page never hangs on sending. */
const AT_ONCE = 25;

const hasEmail = (c: ToChase): c is ToChase & { email: string } => Boolean(c.email);

/** Emails one customer, or everyone who has not been asked in the last days. */
export async function chaseByEmail(customerId: string | null) {
  const session = await verifySession();
  const user = await getCurrentUser();
  const sender = { name: user.name, company: user.company.name };
  const list = (await customersToChase(session.companyId, sender, customerId ?? undefined)).filter((c) => (customerId ? true : c.rested)).filter(hasEmail);
  const say = (k: string, v: string): never => redirect(`${PAGE}?${k}=${encodeURIComponent(v)}`);
  if (list.length === 0) return say("why", customerId ? "This customer has no email address, or nothing is late any more." : "Nobody to email right now.");
  let sent = 0;
  for (const c of list.slice(0, AT_ONCE)) {
    try {
      await emailChase(session.companyId, c, { id: session.userId, company: sender.company });
      sent++;
    } catch (err) {
      console.error(`[chase] email failed for customer ${c.id}:`, err);
      // The first one failing means the mail settings are wrong: stop there.
      if (sent === 0) return say("why", "The email could not be sent. Set up email under Integrations, or send it on WhatsApp.");
    }
  }
  revalidatePath(PAGE);
  const left = list.length - sent;
  return say("reminded", `${sent === 1 && list.length === 1 ? list[0].name : `${sent} ${sent === 1 ? "customer" : "customers"}`}${left > 0 ? `. ${left} still to do: press the button again` : ""}`);
}

/** After WhatsApp was opened with the reminder. */
export async function chasedOnWhatsApp(input: { customerId: string; number: string; message: string }) {
  const session = await verifySession();
  const customer = await db.customer.findFirst({ where: { id: input.customerId, companyId: session.companyId, ...(await customerScope()) }, select: { id: true } });
  if (!customer) return;
  await logWhatsApp(input);
  await markChased(session.companyId, customer.id);
  revalidatePath(PAGE);
}
