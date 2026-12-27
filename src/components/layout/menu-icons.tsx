import { cn } from "@/lib/utils";

/* The AIBOS menu icons, drawn for AIBOS on a 24 grid: open, circuit like
   lines in currentColor, and the light blue point from the logo (.menu-node
   in globals.css). Every icon has at least one point, so the menu reads as
   parts of one linked system. */

type IconProps = { className?: string };

function menuIcon(lines: string, ...points: [x: number, y: number][]) {
  return function MenuIcon({ className }: IconProps) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn("shrink-0", className)}>
        <path d={lines} />
        {points.map(([x, y]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r={1.75} className="menu-node" />
        ))}
      </svg>
    );
  };
}

// The sections
export const HomeIcon = menuIcon("M8.6 20H6a2 2 0 0 1-2-2v-6.7L12 4.3l8 7V18a2 2 0 0 1-2 2h-6v-3.4", [12, 14.6]);
export const SalesIcon = menuIcon("M15.6 6.7 13 4.2a1.5 1.5 0 0 0-1-.4H5.3a1.5 1.5 0 0 0-1.5 1.5V12c0 .4.1.7.4 1l7 7a1.5 1.5 0 0 0 2.1 0l6.7-6.7a1.5 1.5 0 0 0 0-2.1l-1.6-1.6", [8.4, 8.4]);
export const OperationsIcon = menuIcon("M12 3.2 19.8 7.6v8.8L12 20.8l-7.8-4.4V7.6ZM4.5 7.8 10 10.9M19.5 7.8 14 10.9M12 14.3v6.2", [12, 12]);
export const FinanceIcon = menuIcon("M18.5 8V6A1.5 1.5 0 0 0 17 4.5H5.6a2 2 0 0 0 0 4H19a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5.5a2 2 0 0 1-2-2v-11M20.5 14h-2.6", [15.7, 14]);
export const PeopleIcon = menuIcon("M5.2 8.3a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0-7.2 0ZM2.8 19.6a6.1 6.1 0 0 1 12 0M17.2 13.2a6 6 0 0 1 4 5.4", [17, 8.8]);
export const WorkIcon = menuIcon("M5.5 7.8h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM8.6 7.6V6a1.6 1.6 0 0 1 1.6-1.6h3.6A1.6 1.6 0 0 1 15.4 6v1.6M3.7 13.2h6M14.3 13.2h6", [12, 13.2]);
export const ConnectIcon = menuIcon("M10.6 6.9 12.9 4.6a4.6 4.6 0 0 1 6.5 6.5l-2.3 2.3M13.4 17.1l-2.3 2.3a4.6 4.6 0 0 1-6.5-6.5l2.3-2.3", [12, 12]);
export const PlatformIcon = menuIcon("M5.6 4h12.8a1.8 1.8 0 0 1 1.8 1.8v3a1.8 1.8 0 0 1-1.8 1.8h-12.8a1.8 1.8 0 0 1-1.8-1.8v-3a1.8 1.8 0 0 1 1.8-1.8ZM5.6 13.4h12.8a1.8 1.8 0 0 1 1.8 1.8v3a1.8 1.8 0 0 1-1.8 1.8h-12.8a1.8 1.8 0 0 1-1.8-1.8v-3a1.8 1.8 0 0 1 1.8-1.8ZM7.4 7.3h3.4M7.4 16.7h3.4", [16.2, 7.3], [16.2, 16.7]);
export const FavouritesIcon = menuIcon("M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8Z", [12, 12.2]);
export const MoreIcon = menuIcon("M5.6 4h3.4a1.6 1.6 0 0 1 1.6 1.6v3.4a1.6 1.6 0 0 1-1.6 1.6h-3.4a1.6 1.6 0 0 1-1.6-1.6v-3.4a1.6 1.6 0 0 1 1.6-1.6ZM15 4h3.4a1.6 1.6 0 0 1 1.6 1.6v3.4a1.6 1.6 0 0 1-1.6 1.6h-3.4a1.6 1.6 0 0 1-1.6-1.6v-3.4a1.6 1.6 0 0 1 1.6-1.6ZM5.6 13.4h3.4a1.6 1.6 0 0 1 1.6 1.6v3.4a1.6 1.6 0 0 1-1.6 1.6h-3.4a1.6 1.6 0 0 1-1.6-1.6v-3.4a1.6 1.6 0 0 1 1.6-1.6Z", [16.7, 16.7]);

// Their pages
export const DashboardIcon = menuIcon("M5.6 4h3.6a1.6 1.6 0 0 1 1.6 1.6v6a1.6 1.6 0 0 1-1.6 1.6h-3.6a1.6 1.6 0 0 1-1.6-1.6v-6a1.6 1.6 0 0 1 1.6-1.6ZM15.4 10.8h3a1.6 1.6 0 0 1 1.6 1.6v6a1.6 1.6 0 0 1-1.6 1.6h-3a1.6 1.6 0 0 1-1.6-1.6v-6a1.6 1.6 0 0 1 1.6-1.6ZM5.5 20h3.8M5.5 16.8h3.8", [16.9, 6.4]);
export const CalendarIcon = menuIcon("M5.8 5.2h12.4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-12.4a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2ZM8 3.4v3.4M16 3.4v3.4M3.8 10h16.4M8 15.2h3", [15.6, 15.2]);
export const ReportsIcon = menuIcon("M4 4v14a2 2 0 0 0 2 2h14M9 16v-3.5M13.5 16v-6M18 16V9.6", [18, 6.2]);
export const BranchPerformanceIcon = menuIcon("M4.8 11.6V18a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2v-6.4M5.3 4h13.4l1.8 5a2.8 2.8 0 0 1-5.6.3 2.9 2.9 0 0 1-5.8 0A2.8 2.8 0 0 1 3.5 9Z", [12, 16]);
export const CrmIcon = menuIcon("M7 3.8h10.6a2 2 0 0 1 2 2v12.4a2 2 0 0 1-2 2h-10.6a2 2 0 0 1-2-2v-12.4a2 2 0 0 1 2-2ZM3.2 8.2h3.4M3.2 12h3.4M3.2 15.8h3.4M9.4 15.8a3.6 3.6 0 0 1 7 0", [12.9, 9.4]);
export const MarketingIcon = menuIcon("M16.6 4.3l-8.8 4H5.3a1.5 1.5 0 0 0-1.5 1.5v4.4a1.5 1.5 0 0 0 1.5 1.5h2.5l8.8 4ZM7.8 15.7v3a1.4 1.4 0 0 0 1.4 1.4h1.2", [20.4, 12]);
export const QuotesIcon = menuIcon("M13.5 3.8H7a2 2 0 0 0-2 2v12.4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.3ZM13.5 3.8v5.5H19M8.6 12.8h6.6M8.6 16.4h3", [15, 16.4]);
export const OrdersIcon = menuIcon("M3 4.5h1.9a1 1 0 0 1 1 .8l1.9 9.3a1.6 1.6 0 0 0 1.6 1.3h7.7a1.6 1.6 0 0 0 1.6-1.3L20.2 8H6.5", [9.7, 19.6], [17, 19.6]);
export const ReturnsIcon = menuIcon("M8.5 4.5 4 9l4.5 4.5M4.3 9H15a5.2 5.2 0 0 1 0 10.4h-2.8", [9, 19.4]);
export const InvoicingIcon = menuIcon("M5 20.2V5.3a1.5 1.5 0 0 1 1.5-1.5h11A1.5 1.5 0 0 1 19 5.3v14.9l-2.4-1.5-2.3 1.5-2.3-1.5-2.3 1.5-2.3-1.5ZM8.6 8.4h6.8M8.6 12.9h2.8", [14.9, 12.9]);
export const SupportIcon = menuIcon("M4.5 14.5v-2.7a7.5 7.5 0 0 1 15 0v6.4a2.4 2.4 0 0 1-2.4 2.4h-1.4M4.5 13h1.7a1.3 1.3 0 0 1 1.3 1.3v2.8a1.3 1.3 0 0 1-1.3 1.3h-.4a1.3 1.3 0 0 1-1.3-1.3ZM19.5 13h-1.7a1.3 1.3 0 0 0-1.3 1.3v2.8a1.3 1.3 0 0 0 1.3 1.3h1.7", [12.8, 20.6]);
export const InventoryIcon = menuIcon("M9.8 3.8h4.4a1.6 1.6 0 0 1 1.6 1.6v3.8a1.6 1.6 0 0 1-1.6 1.6h-4.4a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6ZM5.4 13.2h4.2a1.6 1.6 0 0 1 1.6 1.6v3.8a1.6 1.6 0 0 1-1.6 1.6h-4.2a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6ZM14.4 13.2h4.2a1.6 1.6 0 0 1 1.6 1.6v3.8a1.6 1.6 0 0 1-1.6 1.6h-4.2a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6Z", [12, 7.3]);
export const TransfersIcon = menuIcon("M10 7.5h10M16.5 4 20 7.5 16.5 11M14 16.5H4M7.5 13 4 16.5 7.5 20", [6, 7.5], [18, 16.5]);
export const ProcurementIcon = menuIcon("M4.8 17H4a1 1 0 0 1-1-1V7.8a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1V17h-3.2M14 10.2h3.4L21 13.8V16a1 1 0 0 1-1 1h-.2M14 17h.2", [7.8, 17.4], [17, 17.4]);
export const PlanningIcon = menuIcon("M3.8 18.7V10l5 3.4V10l5 3.4V5a1 1 0 0 1 1-1h2.4a1 1 0 0 1 1 .9l1.9 13.7a1.5 1.5 0 0 1-1.5 1.6H5.3a1.5 1.5 0 0 1-1.5-1.5ZM12.6 16.8h3.2", [8.8, 16.8]);
export const AccountingIcon = menuIcon("M7 3.8h10a2 2 0 0 1 2 2v12.4a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-12.4a2 2 0 0 1 2-2ZM8.4 7.8h7.2M8.6 12.2h.01M12 12.2h.01M15.4 12.2h.01M8.6 16.2h.01M12 16.2h.01", [15.4, 16.2]);
export const ControllingIcon = menuIcon("M19.3 8.2A8.2 8.2 0 1 1 15.8 4.7M15.9 10.2a4.3 4.3 0 1 1-2.1-2.1M13.9 10.1 20 4", [12, 12]);
export const HrIcon = menuIcon("M5.2 5h13.6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-13.6a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2ZM5.9 15.6a2.9 2.9 0 0 1 5.4 0M14.4 10h3M14.4 14h3", [8.6, 10]);
export const PayrollIcon = menuIcon("M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM3 10.2a3.7 3.7 0 0 0 3.7-3.7M17.3 6.5a3.7 3.7 0 0 0 3.7 3.7M21 13.8a3.7 3.7 0 0 0-3.7 3.7M6.7 17.5A3.7 3.7 0 0 0 3 13.8", [12, 12]);
export const ProjectsIcon = menuIcon("M3.8 18V6.3a1.5 1.5 0 0 1 1.5-1.5h4l2.2 2.6h7.2a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5.3A1.5 1.5 0 0 1 3.8 18ZM8 13.5h4.4", [15.8, 13.5]);
export const AutomationIcon = menuIcon("M12.6 3.5 4.6 13.2h6.2l-.8 7.3 8.6-9.7h-6.2Z", [18.6, 18]);
export const EdiIcon = menuIcon("M5.4 3.8h3.8a1.6 1.6 0 0 1 1.6 1.6v3.8a1.6 1.6 0 0 1-1.6 1.6h-3.8a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6ZM14.8 13.2h3.8a1.6 1.6 0 0 1 1.6 1.6v3.8a1.6 1.6 0 0 1-1.6 1.6h-3.8a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6ZM10.8 7.3h4.9a1 1 0 0 1 1 1v4.9M13.2 16.7H8.3a1 1 0 0 1-1-1v-4.9", [7.3, 7.3], [16.7, 16.7]);
export const CompaniesIcon = menuIcon("M4 20.2V5.5A1.5 1.5 0 0 1 5.5 4h6A1.5 1.5 0 0 1 13 5.5v14.7M13 10h5.5a1.5 1.5 0 0 1 1.5 1.5v8.7M2.8 20.2h18.4M7 8h3M7 12h3M7 16h3", [16.5, 14.6]);
export const MessagesIcon = menuIcon("M20.2 11.5a7.7 7.7 0 0 1-11.3 6.8L4 19.8l1.5-4.6a7.7 7.7 0 1 1 14.7-3.7ZM8.8 11.6H12", [15.6, 11.6]);
export const PlatformSettingsIcon = menuIcon("M4 8h8M17.6 8H20M4 16h2.4M12 16h8", [14.8, 8], [9.2, 16]);
export const CompanyIcon = menuIcon("M5.5 20.2V5.5A1.5 1.5 0 0 1 7 4h10a1.5 1.5 0 0 1 1.5 1.5v14.7M3.5 20.2h17M9 8h1.4M13.6 8H15M9 11.8h1.4M13.6 11.8H15M12 20.2v-1.4", [12, 16.4]);
export const ModulesIcon = menuIcon("M12 3.8 20.4 8.4 12 13 3.6 8.4ZM3.6 12.4 12 17l8.4-4.6M3.6 16.2l8.4 4.6 8.4-4.6", [12, 8.4]);
export const BranchesIcon = menuIcon("M12 20.8c4.4-4 6.8-7.3 6.8-10.6a6.8 6.8 0 1 0-13.6 0c0 3.3 2.4 6.6 6.8 10.6Z", [12, 10.2]);
export const TeamIcon = menuIcon("M12 3.4 19 6v5.6c0 4.3-2.9 7.3-7 9-4.1-1.7-7-4.7-7-9V6ZM8.7 15.4a3.5 3.5 0 0 1 6.6 0", [12, 9.6]);
export const SecurityIcon = menuIcon("M6.4 10.4h11.2a1.6 1.6 0 0 1 1.6 1.6v6.4a1.6 1.6 0 0 1-1.6 1.6H6.4a1.6 1.6 0 0 1-1.6-1.6V12a1.6 1.6 0 0 1 1.6-1.6ZM8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8", [12, 15.2]);
export const IntegrationsIcon = menuIcon("M9 3.6v4M15 3.6v4M6 7.6h12V11a6 6 0 0 1-12 0Z", [12, 20.2]);
export const BillingIcon = menuIcon("M5.2 5.2h13.6a2 2 0 0 1 2 2v9.6a2 2 0 0 1-2 2h-13.6a2 2 0 0 1-2-2v-9.6a2 2 0 0 1 2-2ZM3.2 9.8h17.6M6.8 14.8h3.4", [16.4, 14.8]);
export const BackupsIcon = menuIcon("M4.5 6.2c0-1.5 3.4-2.7 7.5-2.7s7.5 1.2 7.5 2.7-3.4 2.7-7.5 2.7-7.5-1.2-7.5-2.7ZM4.5 6.2v11.6c0 1.5 3.4 2.7 7.5 2.7s7.5-1.2 7.5-2.7V6.2M4.5 12c0 1.5 3.4 2.7 7.5 2.7s7.5-1.2 7.5-2.7");
export const ErrorsIcon = menuIcon("M12 4.2 20.6 19a.9.9 0 0 1-.8 1.4H4.2a.9.9 0 0 1-.8-1.4L12 4.2ZM12 9.6v4.6", [12, 17.2]);
