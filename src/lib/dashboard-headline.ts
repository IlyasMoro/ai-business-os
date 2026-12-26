import { APP_TIME_ZONE, formatCurrency } from "@/lib/utils";

/* The one sentence at the top of the dashboard: the most important thing in
   the business today. Counted from the records, never written by AI. No
   database access here, so the order and the wording can be tested. */

export type HeadlineTopic = "fraud" | "invoices" | "stock" | "approvals" | "tickets";
export type Headline = {
  title: string;
  detail: string;
  href?: string;
  /** What the sentence is about, so it isn't repeated beside it. */
  topic?: HeadlineTopic;
};

export type HeadlineFacts = {
  /** Open serious warnings from Fraud watch; only given for an owner. */
  warnings?: number;
  /** Late invoices, oldest first. Null when this person can't open invoices. */
  overdue: { customer: string; dueDate: Date; balance: number }[] | null;
  lowStock: { products: number; example: string } | null;
  approvals: number;
  tickets: { count: number; oldest: string | null } | null;
  receivedToday: number;
  ordersToday: number | null;
  /** Nothing entered yet, and this person can add customers. */
  isNew: boolean;
};

/** "22 November", with the year when it isn't this year. */
export function longDay(date: Date, now = new Date()) {
  const year = (d: Date) => d.toLocaleDateString("en-ZA", { year: "numeric", timeZone: APP_TIME_ZONE });
  return date.toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "long",
    ...(year(date) === year(now) ? {} : { year: "numeric" as const }),
    timeZone: APP_TIME_ZONE,
  });
}

/** The first of these that is true: possible fraud, money that is late, stock running out,
 * people waiting, then good news. */
export function dashboardHeadline(facts: HeadlineFacts, now = new Date()): Headline {
  const { overdue, lowStock, approvals, tickets, receivedToday, ordersToday } = facts;
  const urgent = ((): Headline | null => {
    if (facts.warnings) {
      // No names or amounts: other people can see this screen too.
      return {
        title: facts.warnings === 1 ? "1 serious warning to check" : `${facts.warnings} serious warnings to check`,
        detail: "Fraud watch found something that doesn't look right.",
        href: "/dashboard/security",
        topic: "fraud",
      };
    }
    const owed = overdue?.reduce((sum, i) => sum + i.balance, 0) ?? 0;
    if (overdue?.length && owed > 0) {
      const [oldest] = overdue;
      const since = `${oldest.customer}, since ${longDay(oldest.dueDate, now)}.`;
      return {
        title: `${formatCurrency(owed)} is overdue from ${new Set(overdue.map((i) => i.customer)).size === 1 ? oldest.customer : "customers"}`,
        detail: overdue.length === 1 ? `1 invoice, since ${longDay(oldest.dueDate, now)}.` : `${overdue.length} invoices. The oldest is ${since}`,
        href: "/dashboard/invoicing?show=overdue#list",
        topic: "invoices",
      };
    }
    if (lowStock && lowStock.products > 0) {
      return {
        title: lowStock.products === 1 ? "1 product needs reordering" : `${lowStock.products} products need reordering`,
        detail: lowStock.example,
        href: "/dashboard/inventory",
        topic: "stock",
      };
    }
    if (approvals > 0) {
      return {
        title: approvals === 1 ? "1 AI action is waiting for approval" : `${approvals} AI actions are waiting for approval`,
        detail: "Nothing happens until an owner or admin approves.",
        href: "/dashboard/assistant",
        topic: "approvals",
      };
    }
    if (tickets && tickets.count > 0) {
      return {
        title: tickets.count === 1 ? "1 customer ticket is open" : `${tickets.count} customer tickets are open`,
        detail: tickets.oldest ? `Waiting longest: ${tickets.oldest}` : "",
        href: "/dashboard/support",
        topic: "tickets",
      };
    }
    return null;
  })();

  const received = `${formatCurrency(receivedToday)} received today`;
  if (urgent) return receivedToday > 0 ? { ...urgent, detail: `${urgent.detail} ${received}.`.trim() } : urgent;
  if (receivedToday > 0) {
    return { title: received, detail: ordersToday ? `${ordersToday} new ${ordersToday === 1 ? "order" : "orders"}. Nothing is late.` : "Nothing is late or waiting." };
  }
  if (facts.isNew) {
    return { title: "Add your first customer to get started", detail: "Then send a quote or an invoice, and your figures appear here.", href: "/dashboard/crm/new" };
  }
  return { title: "Everything is up to date", detail: "Nothing is late or waiting today." };
}
