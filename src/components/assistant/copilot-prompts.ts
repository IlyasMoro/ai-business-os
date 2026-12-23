/* Questions the side panel offers for the page you are on. Only things the
   Copilot can look up today (lib/validation/ai-actions.ts). */

const RECORD = /^\/dashboard\/([a-z]+)\/c[a-z0-9]{20,}(?:\/|$)/;

const FOR_RECORD: Record<string, string[]> = {
  crm: ["Does this customer owe us anything?", "Create a task to call this customer"],
  invoicing: ["Is this invoice overdue?", "Send this customer a payment reminder"],
  sales: ["Does this customer owe us anything?", "Create an invoice for this customer"],
  inventory: ["Is this product running low?", "Create a task to reorder this product"],
  support: ["Set this ticket to high priority", "Create a task to follow this up"],
  projects: ["Create a task for this project"],
};

const FOR_PAGE: Record<string, string[]> = {
  crm: ["Which deals might close this month?", "What is our win rate?"],
  marketing: ["Which campaign works best?", "What does each lead cost us?"],
  quotes: ["Which deals might close this month?", "How much is in the pipeline?"],
  sales: ["Summarize this month's sales", "Who is our top customer this month?"],
  invoicing: ["Who owes me the most?", "Which invoices are overdue?"],
  support: ["Which tickets are most urgent?", "List the open tickets"],
  reports: ["Summarize last month's sales", "What revenue can I expect next month?"],
  projects: ["Which projects are active?", "Create a follow up task"],
};

const EVERYWHERE = ["Which invoices are overdue?", "Summarize this month's sales", "How much is in the pipeline?"];

export function promptsFor(pathname: string): string[] {
  const record = pathname.match(RECORD)?.[1];
  const own = (record ? FOR_RECORD[record] : undefined) ?? FOR_PAGE[pathname.split("/")[2] ?? ""] ?? [];
  return [...new Set([...own, ...EVERYWHERE])].slice(0, 3);
}
