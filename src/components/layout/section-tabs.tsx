import { TabBar } from "@/components/layout/tab-bar";

/* The views of a section that share a menu entry, shown under the title. */
const SECTIONS = {
  Accounting: [
    { href: "/dashboard/accounting", label: "Transactions" },
    { href: "/dashboard/accounting/bills", label: "Supplier bills" },
    { href: "/dashboard/accounting/bank", label: "Bank" },
    { href: "/dashboard/accounting/statements", label: "Reports" },
  ],
  Invoicing: [
    { href: "/dashboard/invoicing", label: "Invoices" },
    { href: "/dashboard/invoicing/owed", label: "Who owes you" },
    { href: "/dashboard/invoicing/repeat", label: "Repeat invoices" },
  ],
  Sales: [
    { href: "/dashboard/sales", label: "Orders" },
    { href: "/dashboard/sales/deliveries", label: "Deliveries" },
  ],
  Payroll: [
    { href: "/dashboard/payroll", label: "Pay runs" },
    { href: "/dashboard/payroll/sars", label: "SARS" },
  ],
} as const;

/** `at` lights up a tab on a page below it. */
export function SectionTabs({ section, at }: { section: keyof typeof SECTIONS; at?: string }) {
  return <TabBar label={section} tabs={SECTIONS[section]} at={at} className="mt-3" />;
}
