import type { StaticImageData } from "next/image";
import crm from "../../../public/screenshots/feature-crm.png";
import inventory from "../../../public/screenshots/feature-inventory.png";
import invoicing from "../../../public/screenshots/feature-invoicing.png";
import accounting from "../../../public/screenshots/feature-accounting.png";
import payroll from "../../../public/screenshots/feature-payroll.png";
import projects from "../../../public/screenshots/feature-projects.png";
import support from "../../../public/screenshots/feature-support.png";
import reports from "../../../public/screenshots/feature-reports.png";
import automation from "../../../public/screenshots/feature-automation.png";
import { BarChart3, Boxes, FolderKanban, LifeBuoy, Receipt, Users, Wallet, Zap, type Icon } from "@/components/ui/icons";

/* Pictures are imported, not linked by path, so a new one gets a new address
   and nobody keeps seeing the old one from their browser's cache. */

/* The landing page features, shown one at a time by FeatureSlider. Each
   pairs a real screenshot of the module (taken from the demo company) with
   the pitch and three things it does. The points only claim what the
   screenshot or the product actually shows. */

export type Feature = {
  name: string;
  /** Short eyebrow above the slide title. */
  label: string;
  description: string;
  icon: Icon;
  /** A real screenshot of the module, taken from the demo company. */
  shot: { src: StaticImageData; alt: string };
  /** Three short points, each true of the screenshot or the product. */
  points: [string, string, string];
};

export const FEATURES: Feature[] = [
  {
    name: "CRM and Sales",
    shot: { src: crm, alt: "The CRM deals page with open pipeline, weighted forecast, win rate and deals by stage" },
    label: "Sales",
    description: "Track deals from first contact to signed, send quotes that become orders, and see your forecast and win rate in one report.",
    icon: Users,
    points: ["Drag deals between stages", "Weighted forecast in rand", "Quotes become orders in one click"],
  },
  {
    name: "Inventory",
    shot: { src: inventory, alt: "The products page with stock value, low stock items and stock health" },
    label: "Stock",
    description: "Set a reorder point once. Products that fall to it are flagged, so you can order before you run out.",
    icon: Boxes,
    points: ["Stock counted at every branch", "Move stock between branches on Growth and up", "Stock value at cost, always current"],
  },
  {
    name: "Invoicing",
    shot: { src: invoicing, alt: "The invoices page with outstanding, overdue and paid invoices" },
    label: "Invoices",
    description: "Turn an order into an invoice with tax and totals worked out. Download it as a PDF, or email it from your own Gmail address once you connect it.",
    icon: Receipt,
    points: ["Tax and totals worked out for you", "Overdue invoices flagged on their own", "Who owes you most, at a glance"],
  },
  {
    name: "Accounting",
    shot: { src: accounting, alt: "The transactions page with income, expenses and net profit" },
    label: "Finance",
    description: "Income and expenses linked back to the invoice or project that created them, so you can always see where a figure came from.",
    icon: Wallet,
    points: ["Paid invoices recorded as income", "Spending sorted by category", "Net profit always up to date"],
  },
  {
    name: "HR and Payroll",
    shot: { src: payroll, alt: "A payroll run with gross pay, deductions and net pay for each employee" },
    label: "People",
    description: "Keep every employee's details and pay in one place. You enter the deductions, such as PAYE and UIF, and AIBOS works out the net pay.",
    icon: Users,
    points: ["One pay run for the whole team", "A PDF payslip for every employee", "Only owners, admins and chosen managers see pay"],
  },
  {
    name: "Projects",
    shot: { src: projects, alt: "The projects page with active, on hold and completed projects" },
    label: "Work",
    description: "Plan the work, give each task to a person with a due date, and see how far every project is.",
    icon: FolderKanban,
    points: ["Tasks with owners and due dates", "Comments on every task", "Progress for each project"],
  },
  {
    name: "Support",
    shot: { src: support, alt: "The tickets page with open, high priority and resolved tickets" },
    label: "Service",
    description: "Keep customer problems out of your inbox. Each ticket has a customer, a priority and its full conversation.",
    icon: LifeBuoy,
    points: ["High priority tickets stand out", "The AI can suggest a priority", "Every reply kept on the ticket"],
  },
  {
    name: "Reports",
    shot: { src: reports, alt: "The reports page with six month income, expenses, net and expected income" },
    label: "Insights",
    description: "Trends over six months, profit for every branch, and a plain list of what stands out and what needs your attention.",
    icon: BarChart3,
    points: ["Six month trends side by side", "Profit and margin for every branch", "Income expected next month"],
  },
  {
    name: "Automation",
    shot: { src: automation, alt: "The automation rules page with reminders, restocking and cleanup switched on" },
    label: "Growth and up",
    description: "Let the system remind customers about late invoices, draft orders for low stock, raise old tickets and clear out dead leads.",
    icon: Zap,
    points: ["Switch each rule on or off", "Drafts wait for your approval", "Runs in the background, every day"],
  },
];
