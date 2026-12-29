import { computeInvoiceSubtotal, computeInvoiceTax } from "@/lib/invoicing-math";
import { formatQty } from "@/lib/quantity";
import { formatCurrency } from "@/lib/utils";
import { AiInvoiceSchema } from "@/lib/validation/ai-actions";

/* What an approval card shows: the summary, for an invoice every line that
   will be on it, and afterwards a link to what was made. Pure. */

export const AI_ACTION_FIELDS = { id: true, summary: true, status: true, type: true, input: true, result: true, error: true } as const;

type Row = { id: string; summary: string; status: "PENDING" | "APPROVED" | "EXECUTED" | "REJECTED" | "FAILED"; type: string; input: string; result: string | null; error: string | null };

export type ActionView = {
  id: string;
  summary: string;
  status: Row["status"];
  /** Text on the left, amount on the right; the last one is the total. */
  lines?: { text: string; note?: string; amount: string }[];
  link?: { href: string; label: string };
  error?: string;
};

function read(text: string | null): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export function toActionView(row: Row): ActionView {
  const view: ActionView = { id: row.id, summary: row.summary, status: row.status };
  if (row.status === "FAILED" && row.error) view.error = row.error;
  if (row.type !== "CREATE_INVOICE") return view;
  const invoice = AiInvoiceSchema.safeParse(read(row.input));
  if (invoice.success) {
    const { lines, taxRate, total } = invoice.data;
    view.lines = [
      ...lines.map((l) => ({
        text: l.description,
        note: `${formatQty(l.quantity, l.unit)} × ${formatCurrency(l.unitPrice)}${l.usualPrice !== null ? `, usual price ${formatCurrency(l.usualPrice)}` : ""}`,
        amount: formatCurrency(l.quantity * l.unitPrice),
      })),
      { text: taxRate > 0 ? `VAT ${taxRate}%` : "No VAT added", amount: formatCurrency(computeInvoiceTax(computeInvoiceSubtotal(lines), taxRate)) },
      { text: "Total", amount: formatCurrency(total) },
    ];
  }
  const made = read(row.result) as { invoiceId?: unknown; invoiceNumber?: unknown } | null;
  if (typeof made?.invoiceId === "string") view.link = { href: `/dashboard/invoicing/${made.invoiceId}`, label: `Open ${made.invoiceNumber}` };
  return view;
}
