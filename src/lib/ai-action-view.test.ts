import { expect, it } from "vitest";
import { toActionView } from "./ai-action-view";

const row = { id: "1", summary: "Create a draft invoice", status: "EXECUTED" as const, type: "CREATE_INVOICE", error: null, result: '{"invoiceId":"abc","invoiceNumber":"INV0031"}' };
const input = JSON.stringify({ customerId: "c", dueDate: "2027-01-28", taxRate: 15, total: 1035, lines: [{ productId: "p", description: "Mince", unit: "KG", quantity: 4.5, unitPrice: 200, usualPrice: 220 }] });

it("shows every line, the VAT and the total of an invoice, and where it is", () => {
  const view = toActionView({ ...row, input });
  expect(view.lines?.map((l) => [l.text, l.amount.replace(/\s/g, " ")])).toEqual([["Mince", "R 900.00"], ["VAT 15%", "R 135.00"], ["Total", "R 1,035.00"]]);
  expect(view.lines?.[0].note).toContain("4.5 kg");
  expect(view.lines?.[0].note).toContain("usual price");
  expect(view.link).toEqual({ href: "/dashboard/invoicing/abc", label: "Open INV0031" });
});

it("still shows older actions, and why one failed", () => {
  expect(toActionView({ ...row, status: "PENDING", result: null, input: '{"customerId":"c","dueDate":"2026-01-01"}' }).lines).toBeUndefined();
  expect(toActionView({ ...row, type: "CREATE_TASK", status: "FAILED", result: null, input: "{}", error: "No project." }).error).toBe("No project.");
});
