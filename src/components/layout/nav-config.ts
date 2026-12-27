import {
  AccountingIcon,
  AutomationIcon,
  BillingIcon,
  BranchPerformanceIcon,
  BranchesIcon,
  CalendarIcon,
  CompaniesIcon,
  CompanyIcon,
  ConnectIcon,
  ControllingIcon,
  CrmIcon,
  DashboardIcon,
  EdiIcon,
  FinanceIcon,
  HrIcon,
  IntegrationsIcon,
  InventoryIcon,
  InvoicingIcon,
  MarketingIcon,
  ErrorsIcon,
  BackupsIcon,
  MessagesIcon,
  ModulesIcon,
  OperationsIcon,
  OrdersIcon,
  PayrollIcon,
  PeopleIcon,
  PlanningIcon,
  PlatformIcon,
  PlatformSettingsIcon,
  ProcurementIcon,
  ProjectsIcon,
  QuotesIcon,
  ReportsIcon,
  ReturnsIcon,
  SalesIcon,
  SupportIcon,
  TeamIcon,
  SecurityIcon,
  TransfersIcon,
  WorkIcon,
} from "./menu-icons";
import { CopilotMark } from "@/components/brand/copilot-mark";

export type Role = "OWNER" | "ADMIN" | "EMPLOYEE";

/** A menu icon: one of the menu icons, or a brand mark such as CopilotMark. */
export type NavIcon = React.ComponentType<{ className?: string }>;

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  roles?: Role[];
  platformAdminOnly?: boolean;
  /** One short line for the hover menu and the search, no hyphens. */
  description?: string;
};

/** `icon` marks the group heading: one of the menu icons in menu-icons.tsx. */
export type NavGroup = {
  label: string;
  icon: NavIcon;
  /** The section's own colour for its icons in the hover menu and when
   * open (validated categorical palette, dark surface steps). */
  color: string;
  items: NavItem[];
};

/** Count shown beside a page in the menu, by href: work waiting there. */
export type NavBadge = { count: number; tone: "red" | "amber" | "blue" };
export type NavBadges = Record<string, NavBadge>;

/** The everyday pages, always visible at the top of the menu above the
 * department groups. Reports is here rather than in a group of its own. */
export const navPinned: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: DashboardIcon, description: "Your business at a glance" },
  // The AIBOS logo's centre point, the assistant's own mark.
  { href: "/dashboard/assistant", label: "Assistant", icon: CopilotMark, description: "Ask the AI questions, get suggested next steps" },
  { href: "/dashboard/calendar", label: "Calendar", icon: CalendarIcon, description: "Due dates, tasks and follow ups" },
  { href: "/dashboard/reports", label: "Reports", icon: ReportsIcon, roles: ["OWNER", "ADMIN"], description: "Revenue, costs and profit over time" },
  { href: "/dashboard/reports/branches", label: "Branch performance", icon: BranchPerformanceIcon, roles: ["OWNER", "ADMIN"], description: "Rank and compare every branch" },
];

/** Modules with no `roles` are visible to everyone; HR/Payroll/Accounting
 * are back-office modules restricted to OWNER/ADMIN. Items with
 * `platformAdminOnly` are hidden from every regular company user, including
 * OWNERs — shown only to the platform operator (see lib/platform-admin.ts).
 * A group whose items are all hidden for the current user is hidden too. */
export const navGroups: NavGroup[] = [
  {
    label: "Customers and Sales",
    color: "#3987e5",
    icon: SalesIcon,
    items: [
      { href: "/dashboard/crm", label: "CRM", icon: CrmIcon, description: "Customers, leads, deals and follow ups" },
      { href: "/dashboard/marketing", label: "Marketing", icon: MarketingIcon, description: "Campaigns, budgets and the leads they bring" },
      { href: "/dashboard/quotes", label: "Quotes", icon: QuotesIcon, description: "Price offers customers accept online" },
      { href: "/dashboard/sales", label: "Sales", icon: OrdersIcon, description: "Customer orders from pending to fulfilled" },
      { href: "/dashboard/returns", label: "Returns", icon: ReturnsIcon, description: "Returned goods, refunds and credit" },
      { href: "/dashboard/invoicing", label: "Invoicing", icon: InvoicingIcon, description: "Invoices, payments and overdue reminders" },
      { href: "/dashboard/support", label: "Support", icon: SupportIcon, description: "Customer tickets and their status" },
    ],
  },
  {
    label: "Operations",
    color: "#d95926",
    icon: OperationsIcon,
    items: [
      { href: "/dashboard/inventory", label: "Inventory", icon: InventoryIcon, description: "Products, stock per branch, kg and expiry" },
      { href: "/dashboard/transfers", label: "Transfers", icon: TransfersIcon, description: "Move stock between branches" },
      { href: "/dashboard/procurement", label: "Procurement", icon: ProcurementIcon, description: "Purchase orders, suppliers and deliveries" },
      { href: "/dashboard/mrp", label: "Planning / MRP", icon: PlanningIcon, description: "What to buy or make, and work orders" },
    ],
  },
  {
    label: "Finance",
    color: "#199e70",
    icon: FinanceIcon,
    items: [
      { href: "/dashboard/accounting", label: "Accounting", icon: AccountingIcon, roles: ["OWNER", "ADMIN"], description: "Income, expenses and the books" },
      { href: "/dashboard/controlling", label: "Controlling", icon: ControllingIcon, roles: ["OWNER", "ADMIN"], description: "Cost centres, budgets and profitability" },
    ],
  },
  {
    label: "People",
    color: "#c98500",
    icon: PeopleIcon,
    items: [
      { href: "/dashboard/hr", label: "HR", icon: HrIcon, roles: ["OWNER", "ADMIN"], description: "Employees, leave and sick days" },
      { href: "/dashboard/payroll", label: "Payroll", icon: PayrollIcon, roles: ["OWNER", "ADMIN"], description: "Pay runs and payslips" },
    ],
  },
  {
    label: "Work Management",
    color: "#d55181",
    icon: WorkIcon,
    items: [
      { href: "/dashboard/projects", label: "Projects", icon: ProjectsIcon, description: "Projects, tasks, budgets and progress" },
      { href: "/dashboard/automation", label: "Automation", icon: AutomationIcon, roles: ["OWNER", "ADMIN"], description: "Rules that run tasks for you" },
    ],
  },
  {
    label: "Connectivity",
    color: "#9085e9",
    icon: ConnectIcon,
    items: [
      { href: "/dashboard/edi", label: "Retailer orders", icon: EdiIcon, roles: ["OWNER", "ADMIN"], description: "EDI files with big retailers and suppliers" },
    ],
  },
  {
    label: "Platform",
    color: "#94a3b8",
    icon: PlatformIcon,
    items: [
      { href: "/dashboard/admin", label: "Companies", icon: CompaniesIcon, platformAdminOnly: true, description: "Every company on the platform" },
      { href: "/dashboard/admin/messages", label: "Messages", icon: MessagesIcon, platformAdminOnly: true, description: "Messages sent through the contact form" },
      { href: "/dashboard/admin/errors", label: "Errors", icon: ErrorsIcon, platformAdminOnly: true, description: "What broke, where and how often" },
      { href: "/dashboard/admin/backups", label: "Backups", icon: BackupsIcon, platformAdminOnly: true, description: "Daily copies of all data, kept somewhere else" },
      { href: "/dashboard/platform-settings", label: "Platform Settings", icon: PlatformSettingsIcon, platformAdminOnly: true, description: "Keys and settings for the whole platform" },
    ],
  },
];

/** Company settings: Menu, in the top bar, opens them,
 * with tabs across the top of each page, so they stay out of the everyday
 * menu. Search still finds every one. */
export const navSettings: NavItem[] = [
  { href: "/dashboard/settings", label: "Company", icon: CompanyIcon, roles: ["OWNER", "ADMIN"], description: "Name, industry and logo" },
  { href: "/dashboard/settings/modules", label: "Modules", icon: ModulesIcon, roles: ["OWNER", "ADMIN"], description: "Turn modules on or off for the whole company" },
  { href: "/dashboard/branches", label: "Branches", icon: BranchesIcon, roles: ["OWNER", "ADMIN"], description: "Add and manage your branches" },
  { href: "/dashboard/team", label: "Team and roles", icon: TeamIcon, roles: ["OWNER", "ADMIN"], description: "Who can sign in, and what each role can open" },
  { href: "/dashboard/security", label: "Security", icon: SecurityIcon, roles: ["OWNER"], description: "Fraud watch, the audit log and protection rules" },
  { href: "/dashboard/integrations", label: "Integrations", icon: IntegrationsIcon, roles: ["OWNER", "ADMIN"], description: "Google, email and other connected apps" },
  { href: "/dashboard/billing", label: "Plan and billing", icon: BillingIcon, roles: ["OWNER"], description: "Your plan, payments and invoices" },
];

export const navItems: NavItem[] = [...navGroups.flatMap((group) => group.items), ...navSettings];

/** The pinned pages and groups this user may see: role, platform admin and
 * the modules the company switched off. Shared by the sidebar and search. */
export function visibleNav({ role, isPlatformAdmin = false, hiddenHrefs = [] }: { role: Role; isPlatformAdmin?: boolean; hiddenHrefs?: string[] }) {
  const visible = (item: NavItem) => {
    if (hiddenHrefs.includes(item.href)) return false;
    if (item.platformAdminOnly) return isPlatformAdmin;
    return !item.roles || item.roles.includes(role);
  };
  return {
    pinned: navPinned.filter(visible),
    groups: navGroups.map((group) => ({ ...group, items: group.items.filter(visible) })).filter((group) => group.items.length > 0),
    settings: navSettings.filter(visible),
  };
}
