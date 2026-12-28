import type { StaticImageData } from "next/image";
import crm from "../../../public/screenshots/feature-crm.webp";
import inventory from "../../../public/screenshots/feature-inventory.webp";
import invoicing from "../../../public/screenshots/feature-invoicing.webp";
import bills from "../../../public/screenshots/feature-bills.webp";
import accounting from "../../../public/screenshots/feature-accounting.webp";
import payroll from "../../../public/screenshots/feature-payroll.webp";
import projects from "../../../public/screenshots/feature-projects.webp";
import support from "../../../public/screenshots/feature-support.webp";
import reports from "../../../public/screenshots/feature-reports.webp";
import { BarChart3, Boxes, FolderKanban, LifeBuoy, Receipt, ShoppingCart, Users, UserSquare2, Wallet, type Icon } from "@/components/ui/icons";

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
    name: "Customers and sales",
    shot: { src: crm, alt: "The CRM deals page with open pipeline, weighted forecast, win rate and deals by stage" },
    label: "Sales",
    description: "Follow every deal, send a quote, and turn it into an order when the customer accepts online.",
    icon: Users,
    points: ["Drag deals between stages", "Quote links ready for WhatsApp", "Deliveries signed on the driver's phone"],
  },
  {
    name: "Stock",
    shot: { src: inventory, alt: "The products page with stock value, low stock items and stock health" },
    label: "Stock",
    description: "Know what every branch has. Products that fall to their reorder point are flagged, so you can order before you run out.",
    icon: Boxes,
    points: ["Scan barcodes with your phone", "Move stock between branches on Growth and up", "Stock value at cost, always current"],
  },
  {
    name: "Invoices",
    shot: { src: invoicing, alt: "The invoices page with outstanding, overdue and paid invoices" },
    label: "Invoices",
    description: "Turn an order into an invoice with tax and totals worked out, with your own logo on the PDF.",
    icon: Receipt,
    points: ["Repeat the monthly ones by themselves", "Who owes you, and for how long", "A statement for every customer"],
  },
  {
    name: "Supplier bills",
    shot: { src: bills, alt: "The supplier bills page with what is owed, what is overdue and what is due in 7 days" },
    label: "Buying",
    description: "Order from suppliers, receive the goods, and see what you owe and by when.",
    icon: ShoppingCart,
    points: ["A received order becomes a bill", "What is due in the next 7 days", "What you owe each supplier"],
  },
  {
    name: "Accounting",
    shot: { src: accounting, alt: "The profit and loss report with income, cost of sales and gross profit" },
    label: "Finance",
    description: "Import your bank statement, match it to your invoices and bills, and read how the business is really doing.",
    icon: Wallet,
    points: ["Bank lines matched to invoices", "Profit and loss, and balance sheet", "Books you can close, so nothing changes later"],
  },
  {
    name: "People and payroll",
    shot: { src: payroll, alt: "A payroll run with gross pay, PAYE, UIF and net pay for each employee" },
    label: "People",
    description: "Keep every employee's details and pay in one place. AIBOS works out PAYE, UIF and net pay, and keeps count of everyone's leave.",
    icon: UserSquare2,
    points: ["PAYE and UIF worked out for you to check", "A PDF payslip for every employee", "Annual, sick and family leave, with the days left"],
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
    shot: { src: reports, alt: "The reports page with income, expenses, net and expected income, and profit by branch" },
    label: "Insights",
    description: "Trends over any period, profit for every branch, and a plain list of what needs your attention.",
    icon: BarChart3,
    points: ["Three months, six months or a tax year", "Profit and margin for every branch", "Income expected next month"],
  },
];
