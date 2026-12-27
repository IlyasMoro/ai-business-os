import { formatCurrency } from "@/lib/utils";

/* Plain words for the audit log: "PurchaseOrder" becomes "Purchase order",
   unitPrice 120 → 80 becomes "Unit price: R 120.00 → R 80.00". Pure. */

const ENTITIES: Record<string, [name: string, path?: string]> = {
  Company: ["Company settings", "/dashboard/settings"],
  User: ["Team member", "/dashboard/team"],
  TeamInvite: ["Invitation", "/dashboard/team"],
  CompanyRole: ["Role", "/dashboard/team/roles"],
  Passkey: ["Passkey"],
  ExternalLogin: ["Google or Microsoft sign in"],
  Customer: ["Customer", "/dashboard/crm/$"],
  Contact: ["Contact person"],
  Deal: ["Deal"],
  Product: ["Product", "/dashboard/inventory/$"],
  Supplier: ["Supplier"],
  PurchaseOrder: ["Purchase order", "/dashboard/procurement/$"],
  PurchaseOrderItem: ["Purchase order line"],
  Order: ["Sales order", "/dashboard/sales/$"],
  OrderItem: ["Sales order line"],
  Quote: ["Quote", "/dashboard/quotes/$"],
  QuoteItem: ["Quote line"],
  ReturnAuthorization: ["Return", "/dashboard/returns/$"],
  ReturnItem: ["Return line"],
  Invoice: ["Invoice", "/dashboard/invoicing/$"],
  InvoiceLineItem: ["Invoice line"],
  InvoicePayment: ["Payment received"],
  CreditNote: ["Credit note"],
  Transaction: ["Income or expense", "/dashboard/accounting/$"],
  Employee: ["Employee", "/dashboard/hr/$"],
  LeaveRequest: ["Leave"],
  LeaveSettings: ["Leave rules"],
  PayrollRun: ["Pay run", "/dashboard/payroll/$"],
  PayrollItem: ["Pay run line"],
  Ticket: ["Support ticket", "/dashboard/support/$"],
  BranchStock: ["Stock level per branch"],
  StockTransfer: ["Stock transfer"],
  StockTransferItem: ["Stock transfer line"],
  StockMovement: ["Old stock movement"],
  LotMovement: ["Old lot movement"],
  StockLot: ["Lot"],
  BomLine: ["Recipe line"],
  CoAllocation: ["Cost allocation"],
  CoAllocationReceiver: ["Cost allocation line"],
  CoPosting: ["Internal cost posting"],
  CrmSettings: ["CRM settings"],
  CrmRule: ["CRM rule"],
  MrpSettings: ["Planning settings"],
  EdiSettings: ["Retailer order settings"],
  EdiPartner: ["Retailer"],
  GoogleIntegration: ["Google connection"],
  FraudSettings: ["Protection rules", "/dashboard/security/protection"],
  FraudAlert: ["Fraud watch warning"],
  Export: ["Download"],
  SupplierBill: ["Supplier bill", "/dashboard/accounting/bills/$"],
  BillPayment: ["Payment to a supplier"],
  BankAccount: ["Bank account", "/dashboard/accounting/bank"],
  BankLine: ["Bank statement line", "/dashboard/accounting/bank"],
  BankMatch: ["Bank match", "/dashboard/accounting/bank"],
  CategoryAccount: ["Account of a category", "/dashboard/accounting/statements/setup"],
  OpeningBalances: ["Opening balances", "/dashboard/accounting/statements/setup"],
  RepeatInvoice: ["Repeat invoice", "/dashboard/invoicing/repeat/$"],
  RepeatInvoiceLine: ["Repeat invoice line"],
  DeliveryNote: ["Delivery note", "/dashboard/sales/deliveries/$"],
  DeliveryNoteItem: ["Delivery note line"],
  EmployerTaxInfo: ["Company details for SARS", "/dashboard/payroll/sars/company"],
  EmployeeTaxInfo: ["Tax details of an employee"],
  SarsPayment: ["Payment to SARS", "/dashboard/payroll/sars"],
};

/** "costCenter" and "CostCenter" to "Cost center". */
export function humanize(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const entityName = (entity: string) => ENTITIES[entity]?.[0] ?? humanize(entity);

/** Where the record can be opened, when it has a page of its own. */
export function entityHref(entity: string, id: string | null): string | null {
  const path = ENTITIES[entity]?.[1];
  if (!path) return null;
  return path.includes("$") ? (id ? path.replace("$", id) : null) : path;
}

export const ACTIONS: Record<string, string> = {
  CREATE: "Added",
  UPDATE: "Changed",
  DELETE: "Deleted",
  LOGIN: "Signed in",
  LOGIN_FAILED: "Failed sign in",
  LOGIN_LOCKED: "Account locked",
  EXPORT: "Downloaded",
};

/** Fields that hold another record's id, and the kind of record. */
export const LINKS: Record<string, string> = {
  customerId: "customer",
  supplierId: "supplier",
  productId: "product",
  employeeId: "employee",
  branchId: "branch",
  fromBranchId: "branch",
  toBranchId: "branch",
  userId: "user",
  assigneeId: "user",
  ownerId: "user",
  projectId: "project",
  companyRoleId: "companyRole",
  costCenterId: "costCenter",
};

const LABELS: Record<string, string> = {
  passwordHash: "Password",
  twoFactorEnabledAt: "Two step sign in, on since",
  twoFactorSecret: "Two step sign in key",
  logoData: "Logo",
  booksLockedUntil: "Books closed up to",
  requireTwoStep: "Owners and admins must use two steps",
  twoStepDueAt: "Two step sign in, needed from",
  twoPersonPayroll: "Two people for payroll",
  twoPersonPurchases: "Two people for orders from",
  dayStart: "Working day starts at",
  dayEnd: "Working day ends at",
  companyRoleId: "Role",
  sku: "SKU",
  paye: "PAYE",
  uif: "UIF",
  payeNumber: "PAYE number",
  sdlNumber: "SDL number",
  uifNumber: "UIF number",
  paysSdl: "Pays SDL",
  sicCode: "Industry code",
  idNumber: "Id number",
  vatNumber: "VAT number",
};
const MONEY = /(amount|price|cost|total|salary|pay|deduction|deductions|budget|refund|creditlimit|purchases|paye|uif|value)$/i;
const HIDDEN = new Set(["id", "companyId", "createdAt", "updatedAt", "key"]);

const fieldName = (key: string) => LABELS[key] ?? humanize(key.replace(/Id$/, ""));

export function showValue(key: string, value: unknown, names: Map<string, string>): string {
  if (value === null || value === undefined || value === "") return "nothing";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return MONEY.test(key) ? formatCurrency(value) : String(value);
  if (typeof value === "object") {
    const text = JSON.stringify(value);
    return text.length > 120 ? `${text.slice(0, 120)}…` : text;
  }
  const text = String(value);
  if (LINKS[key]) return names.get(text) ?? "one that is gone";
  const time = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(text);
  if (time) {
    const at = new Date(`${text.replace(/Z$/, "")}Z`);
    const midnight = time[2] === "00:00";
    return at.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(midnight ? { timeZone: "UTC" } : { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" }) });
  }
  if (/^[A-Z][A-Z_]+$/.test(text)) return humanize(text);
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

export type FieldChange = { field: string; from?: string; to?: string };

/** What a line of the log says, field by field. */
export function describeChange(row: { action: string; before: unknown; after: unknown }, names: Map<string, string>): FieldChange[] {
  const before = (row.before ?? {}) as Record<string, unknown>;
  const after = (row.after ?? {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    // An id we have no name for says nothing to a reader.
    .filter((k) => !HIDDEN.has(k) && (!/Id$/.test(k) || LINKS[k]))
    .map((k) => ({
      field: fieldName(k),
      ...(row.action === "CREATE" ? {} : { from: showValue(k, before[k], names) }),
      ...(row.action === "DELETE" ? {} : { to: showValue(k, after[k], names) }),
    }));
}
