import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { ALARM_HOURS, type Alarm } from "@/lib/alarms";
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
 * Only from the modules this member can open. With ?alarms=1, only what has
 * a time of day: events, and the member's own customer reminders. */
export async function GET(request: Request) {
  const session = await requireModuleApi("calendar");
  if (session instanceof Response) return session;
  if (new URL(request.url).searchParams.has("alarms")) {
    // Ten minutes back, so one that is due while the page loads still rings.
    const between = { gte: new Date(Date.now() - 600_000), lte: new Date(Date.now() + ALARM_HOURS * 3_600_000) };
    const [events, reminders] = await Promise.all([
      db.calendarEvent.findMany({ where: { companyId: session.companyId, startAt: between }, orderBy: { startAt: "asc" }, take: 50, select: { id: true, title: true, startAt: true } }),
      canOpenModule(session, "crm")
        ? db.followUp.findMany({ where: { companyId: session.companyId, assigneeId: session.userId, createdById: { not: null }, doneAt: null, dueAt: between }, orderBy: { dueAt: "asc" }, take: 50, select: { id: true, title: true, dueAt: true, customer: { select: { id: true, name: true } } } })
        : [],
    ]);
    const alarms: Alarm[] = [
      ...events.map((e) => ({ id: `event-${e.id}`, title: e.title, detail: "Calendar", href: "/dashboard/calendar", at: e.startAt.getTime() })),
      ...reminders.map((r) => ({ id: `reminder-${r.id}`, title: r.title, detail: r.customer.name, href: `/dashboard/crm/${r.customer.id}`, at: r.dueAt.getTime() })),
    ];
    return NextResponse.json({ alarms }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const today = todayInSouthAfrica();
  const items = await getAgendaItems(session.companyId, { from: today, to: new Date(today.getTime() + 7 * 86_400_000), take: 100 });
  const mine = items.filter(({ kind }) => !KIND[kind].module || canOpenModule(session, KIND[kind].module!));
  const week = weekOf(
    mine.map((i) => ({ id: `${i.kind}-${i.id}`, title: i.title, detail: [i.kind === "leave" && i.subtitle ? "" : KIND[i.kind].label, i.subtitle].filter(Boolean).join(", ").slice(0, 120), href: i.href ?? "/dashboard/calendar", from: dayKey(i.date), to: i.until && dayKey(i.until) })),
    new Date(`${dayKey(today)}T00:00:00Z`)
  );
  return NextResponse.json(week, { headers: { "Cache-Control": "private, no-store" } });
}
