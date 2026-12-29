/* The words for asking a customer to pay, firmer the later it gets. Pure. */

import { daysLate } from "@/lib/ageing";
import { formatCurrency, formatDate } from "@/lib/utils";

export type LateInvoice = { invoiceNumber: string; dueDate: Date; owed: number };
export type ChaseTone = "friendly" | "firm" | "last";

/** Nobody is asked again within this many days. */
export const CHASE_REST_DAYS = 3;

export const CHASE_LABEL: Record<ChaseTone, string> = { friendly: "Friendly reminder", firm: "Firm reminder", last: "Final reminder" };

export function chaseTone(days: number): ChaseTone {
  return days <= 7 ? "friendly" : days <= 30 ? "firm" : "last";
}

export function chaseMessage({ customer, sender, company, invoices, now }: { customer: string; sender: string; company: string; invoices: LateInvoice[]; now: Date }): string {
  const list = [...invoices].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const oldest = list[0];
  const days = daysLate(oldest.dueDate, now);
  const total = formatCurrency(Math.round(list.reduce((s, i) => s + i.owed, 0) * 100) / 100);
  const one = list.length === 1;
  const numbers = list.length <= 4 ? list.map((i) => i.invoiceNumber).join(", ") : `${list.slice(0, 3).map((i) => i.invoiceNumber).join(", ")} and ${list.length - 3} more`;
  const late = `${days} ${days === 1 ? "day" : "days"}`;
  const what = one ? `invoice ${oldest.invoiceNumber} for ${total}` : `${list.length} invoices (${numbers}), ${total} together`;
  const hello = `Hello ${customer}, this is ${sender} from ${company}.`;
  switch (chaseTone(days)) {
    case "friendly":
      return `${hello} A friendly reminder about ${what}. ${one ? "It was" : "The oldest was"} due on ${formatDate(oldest.dueDate)}. When can we expect your payment? If you have already paid, thank you, and please ignore this message.`;
    case "firm":
      return `${hello} We have not yet received payment for ${what}. ${one ? "It is" : "The oldest is"} now ${late} late. Please pay this week, or tell me if something is holding it up so we can sort it out.`;
    case "last":
      return `${hello} ${one ? `Payment for ${what} is` : `You have ${what.replace(" invoices", " unpaid invoices")}. The oldest is`} now ${late} late. Please pay by ${formatDate(new Date(now.getTime() + 7 * 86_400_000))}, or contact me today so we can agree on a payment plan.`;
  }
}
