import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { getAgendaItems, type AgendaItem } from "@/lib/agenda";
import { weekOf } from "@/lib/agenda-week";
import { dayKey, todayInSouthAfrica } from "@/lib/month-grid";
import { canOpenModule, type ModuleKey } from "@/lib/role-access";

const KIND: Record<AgendaItem["kind"], { label: string; module?: ModuleKey }> = {
  event: { label: "Event" },
  invoice: { label: "Invoice due", module: "invoicing" },
  task: { label: "Task due", module: "projects" },
  project: { label: "Project due", module: "projects" },
  payroll: { label: "Payroll to pay", module: "payroll" },
  reminder: { label: "Reminder", module: "crm" },
  deal: { label: "Deal expected to close", module: "crm" },
  leave: { label: "Leave" },
};

/** What is coming in the next seven days, for the clock in the top bar.
 * Only from the modules this member can open. */
export async function GET() {
  const session = await requireModuleApi("calendar");
  if (session instanceof Response) return session;
  const today = todayInSouthAfrica();
  const items = await getAgendaItems(session.companyId, { from: today, to: new Date(today.getTime() + 7 * 86_400_000), take: 100 });
  const mine = items.filter(({ kind }) => !KIND[kind].module || canOpenModule(session, KIND[kind].module!));
  const week = weekOf(
    mine.map((i) => ({ id: `${i.kind}-${i.id}`, title: i.title, detail: [i.kind === "leave" && i.subtitle ? "" : KIND[i.kind].label, i.subtitle].filter(Boolean).join(", ").slice(0, 120), href: i.href ?? "/dashboard/calendar", from: dayKey(i.date), to: i.until && dayKey(i.until) })),
    new Date(`${dayKey(today)}T00:00:00Z`)
  );
  return NextResponse.json(week, { headers: { "Cache-Control": "private, no-store" } });
}
