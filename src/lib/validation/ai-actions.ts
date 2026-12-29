import type { ModuleKey } from "@/lib/role-access";
import { formatDate } from "@/lib/utils";
import * as z from "zod";
import type { Groq } from "groq-sdk";
import { TicketStatusValues, TicketPriorityValues } from "@/lib/validation/support";

export const CustomerStatusValues = ["LEAD", "ACTIVE", "INACTIVE"] as const;
export const SalesPeriodValues = ["this_month", "last_month"] as const;
export const PipelineClosingValues = ["this_month", "next_month", "this_quarter", "overdue"] as const;
export const CampaignReportStatusValues = ["DRAFT", "ACTIVE", "PAUSED", "COMPLETED"] as const;

// ---------- Tool definitions (Groq / OpenAI-compatible function schema) ----------

export const TOOL_DEFINITIONS: Groq.Chat.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "find_customer",
      description:
        "Search for a customer by name or email. Returns matching customers with their id, name, and status. Use this before proposing any action that targets a specific customer.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Name or email to search for." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_open_tickets",
      description: "List open or in-progress support tickets, with their id, subject, priority, and customer name.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_overdue_invoices",
      description: "List unpaid invoices (sent and not yet due, or past due), with id, invoice number, customer name, amount still owed, due date, and whether each one is past due.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_projects",
      description: "List active projects with their id and name, so a task can be attached to one.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "create_task",
      description:
        "Propose creating a follow-up task. This does not create the task immediately — it submits a proposal that a human must approve first.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short task title." },
          description: { type: "string", description: "Optional extra detail." },
          dueDate: { type: "string", description: "Optional due date, YYYY-MM-DD." },
          projectId: {
            type: "string",
            description: "Optional id of an existing project (from list_projects) to attach the task to.",
          },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_ticket_status",
      description: "Propose changing a support ticket's status. Requires a ticket id from list_open_tickets.",
      parameters: {
        type: "object",
        properties: {
          ticketId: { type: "string" },
          status: { type: "string", enum: [...TicketStatusValues] },
        },
        required: ["ticketId", "status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_ticket_priority",
      description: "Propose changing a support ticket's priority. Requires a ticket id from list_open_tickets.",
      parameters: {
        type: "object",
        properties: {
          ticketId: { type: "string" },
          priority: { type: "string", enum: [...TicketPriorityValues] },
        },
        required: ["ticketId", "priority"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_customer_status",
      description: "Propose changing a customer's status (e.g. flagging as inactive). Requires a customer id from find_customer.",
      parameters: {
        type: "object",
        properties: {
          customerId: { type: "string" },
          status: { type: "string", enum: [...CustomerStatusValues] },
        },
        required: ["customerId", "status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "summarize_sales",
      description:
        "Get a summary of sales for a period: number of orders, total order value, average order value, and the top customer by order value. Read-only, runs immediately.",
      parameters: {
        type: "object",
        properties: {
          period: {
            type: "string",
            enum: [...SalesPeriodValues],
            description: "Defaults to this_month if omitted.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "forecast_next_month_revenue",
      description:
        "Estimate next month's revenue using a trailing 3-month average of recorded income. This is a rough trend estimate, not a guarantee. Say so when reporting it. Read-only, runs immediately.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "pipeline_report",
      description:
        "Get the CRM sales pipeline: open pipeline value and weighted forecast (value times chance of winning), open deals by stage, forecast by expected close month, win rate and won value this quarter, and a list of matching open deals (title, customer, stage, value, chance, expected close, owner). Use for questions like 'which deals might close this month', 'what is in the pipeline', or 'what's our win rate'. Read-only, runs immediately.",
      parameters: {
        type: "object",
        properties: {
          closing: {
            type: "string",
            enum: [...PipelineClosingValues],
            description: "Only list open deals expected to close in this window. Omit to list the largest open deals.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "campaign_report",
      description:
        "Get marketing campaign results: for each campaign its channel, status, budget, amount spent, leads, how many became customers, deals won, revenue from paid invoices, cost per lead and return on spend (null until spend is recorded), plus totals for all campaigns. Use for questions like 'which campaign works best', 'what did the spring promo bring in', or 'what is our cost per lead'. Read-only, runs immediately.",
      parameters: {
        type: "object",
        properties: {
          // Nullable: models often send null for filters they don't use,
          // and Groq rejects that against a plain string schema.
          name: { type: ["string", "null"], description: "Only campaigns whose name contains this text. Omit or null for all campaigns." },
          status: { type: ["string", "null"], enum: [...CampaignReportStatusValues, null], description: "Only campaigns with this status. Omit or null for every status." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_invoice",
      description:
        "Propose a draft invoice with its lines. Requires a customer id from find_customer. Prices and VAT are looked up by the system: only give unitPrice when the person named a price, or for something that is not a product. If the person did not say what to bill, ask first.",
      parameters: {
        type: "object",
        properties: {
          customerId: { type: "string" },
          dueDate: { type: ["string", "null"], description: "Due date, YYYY-MM-DD. Null when the person gave none: it becomes 30 days from today." },
          lines: {
            type: "array",
            description: "What is billed, one entry per product or service.",
            items: {
              type: "object",
              properties: {
                product: { type: ["string", "null"], description: "Product name or SKU, as the person said it. Null for a service that is not a product." },
                description: { type: ["string", "null"], description: "Only for a service: what it is." },
                quantity: { type: "number", description: "How many, or the kilograms or litres." },
                unitPrice: { type: ["number", "null"], description: "Price for one in rand, before VAT. Null to use the product's own price." },
              },
              required: ["quantity"],
            },
          },
        },
        required: ["customerId", "lines"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_overdue_reminder",
      description:
        "Propose emailing a customer a reminder about their overdue/outstanding invoices. Requires a customer id — from find_customer or list_overdue_invoices.",
      parameters: {
        type: "object",
        properties: {
          customerId: { type: "string" },
        },
        required: ["customerId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_customers_to_chase",
      description: "Customers with invoices past their due date, who to ask for payment first: amount late, days late and when they were last reminded. Read-only.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_low_stock",
      description: "List products at or below their reorder level: product, branch, how much is left and the reorder level. Use for low stock, what to reorder or what is running out. Read-only.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "find_product",
      description: "Look up a product by name or SKU: its price and how much is in stock at each branch. Read-only.",
      parameters: { type: "object", properties: { query: { type: "string", description: "Product name or SKU." } }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "list_open_orders",
      description: "List sales orders not finished yet (pending or confirmed) with customer, value and date. Read-only.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_open_purchase_orders",
      description: "List purchase orders to suppliers that are drafted or ordered but not received, with the expected date and whether they are late. Read-only.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "summarize_spending",
      description: "Expenses by category, total income and net for this month or last month. Use for what we spend money on, costs or profit in a month. Read-only.",
      parameters: { type: "object", properties: { period: { type: "string", enum: [...SalesPeriodValues], description: "Defaults to this_month." } } },
    },
  },
  {
    type: "function",
    function: {
      name: "list_team",
      description: "List active employees with their position, department and branch. Pay is never included. Read-only.",
      parameters: { type: "object", properties: {} },
    },
  },
];

const READ_TOOL_NAMES = new Set([
  "find_customer",
  "list_open_tickets",
  "list_overdue_invoices",
  "list_projects",
  "summarize_sales",
  "forecast_next_month_revenue",
  "pipeline_report",
  "campaign_report",
  "list_customers_to_chase",
  "list_low_stock",
  "find_product",
  "list_open_orders",
  "list_open_purchase_orders",
  "summarize_spending",
  "list_team",
]);

export function isReadTool(name: string) {
  return READ_TOOL_NAMES.has(name);
}

export function isKnownTool(name: string) {
  return TOOL_DEFINITIONS.some((tool) => tool.function?.name === name);
}

/** The module each tool reads or changes. The assistant only offers, and
 * only runs, the tools for modules the member can open, so it never
 * becomes a way around their role. */
export const TOOL_MODULE: Record<string, ModuleKey> = {
  find_customer: "crm",
  update_customer_status: "crm",
  pipeline_report: "crm",
  list_open_tickets: "support",
  update_ticket_status: "support",
  update_ticket_priority: "support",
  list_overdue_invoices: "invoicing",
  create_invoice: "invoicing",
  list_customers_to_chase: "invoicing",
  send_overdue_reminder: "invoicing",
  list_projects: "projects",
  create_task: "projects",
  summarize_sales: "sales",
  forecast_next_month_revenue: "accounting",
  campaign_report: "marketing",
  list_low_stock: "inventory",
  find_product: "inventory",
  list_open_orders: "sales",
  list_open_purchase_orders: "procurement",
  summarize_spending: "accounting",
  list_team: "hr",
};

// ---------- Argument validation ----------

export const FindCustomerArgs = z.object({ query: z.string().min(1) });
export const CreateTaskArgs = z.object({
  title: z.string().min(1),
  description: z.string().trim().optional(),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "dueDate must be YYYY-MM-DD." })
    .optional(),
  projectId: z.string().trim().optional(),
});
export const UpdateTicketStatusArgs = z.object({
  ticketId: z.string().min(1),
  status: z.enum(TicketStatusValues),
});
export const UpdateTicketPriorityArgs = z.object({
  ticketId: z.string().min(1),
  priority: z.enum(TicketPriorityValues),
});
export const UpdateCustomerStatusArgs = z.object({
  customerId: z.string().min(1),
  status: z.enum(CustomerStatusValues),
});
export const CampaignReportArgs = z.object({
  name: z.string().trim().max(200).nullish(),
  status: z.enum(CampaignReportStatusValues).nullish(),
});
export const PipelineReportArgs = z.object({
  closing: z.enum(PipelineClosingValues).optional(),
});
export const SummarizeSalesArgs = z.object({
  period: z.enum(SalesPeriodValues).optional(),
});
export const FindProductArgs = z.object({ query: z.string().trim().min(1).max(100) });
export const SpendingArgs = z.object({ period: z.enum(SalesPeriodValues).nullish() });
export const CreateInvoiceArgs = z.object({
  customerId: z.string().min(1),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "dueDate must be YYYY-MM-DD." })
    .nullish(),
  lines: z
    .array(
      z.object({
        product: z.string().trim().max(200).nullish(),
        description: z.string().trim().max(300).nullish(),
        quantity: z.number().positive().max(1_000_000),
        unitPrice: z.number().min(0).max(100_000_000).nullish(),
      })
    )
    .min(1)
    .max(50),
});
export type CreateInvoiceInput = z.infer<typeof CreateInvoiceArgs>;

/** The invoice as looked up and shown for approval (lib/ai-invoice.ts). */
export const AiInvoiceSchema = z.object({
  customerId: z.string(),
  dueDate: z.string(),
  taxRate: z.number(),
  total: z.number(),
  lines: z.array(z.object({ productId: z.string().nullable(), description: z.string(), unit: z.enum(["EACH", "KG", "L"]).nullable(), quantity: z.number(), unitPrice: z.number(), usualPrice: z.number().nullable() })).min(1),
});
export type AiInvoice = z.infer<typeof AiInvoiceSchema>;
export const SendOverdueReminderArgs = z.object({
  customerId: z.string().min(1),
});

// ---------- Summary formatters ----------

// The approval cards read like the rest of the app: "due 9 Oct 2026",
// "status to in progress", never 2026-10-09 or IN_PROGRESS.
const day = (iso: string) => formatDate(`${iso}T12:00:00Z`);
const word = (value: string) => value.toLowerCase().replace(/_/g, " ");

export function summarizeCreateTask(args: { title: string; dueDate?: string }) {
  return `Create task "${args.title}"${args.dueDate ? ` due ${day(args.dueDate)}` : ""}`;
}

export function summarizeUpdateTicketStatus(subject: string, status: string) {
  return `Set ticket "${subject}" status to ${word(status)}`;
}

export function summarizeUpdateTicketPriority(subject: string, priority: string) {
  return `Set ticket "${subject}" priority to ${word(priority)}`;
}

export function summarizeUpdateCustomerStatus(name: string, status: string) {
  return `Set customer "${name}" status to ${word(status)}`;
}

export function summarizeCreateInvoice(customerName: string, dueDate: string, total: string) {
  return `Create a draft invoice for "${customerName}", ${total}, due ${day(dueDate)}`;
}

export function summarizeSendOverdueReminder(customerName: string) {
  return `Email "${customerName}" a payment reminder with their statement`;
}
