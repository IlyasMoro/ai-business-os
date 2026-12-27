import Link from "next/link";
import { addDays, addMonths, format } from "date-fns";
import { db } from "@/lib/db";
import { cn, formatCurrency, formatDate, formatWeekdayDate } from "@/lib/utils";
import { dayKey, monthKey, monthWeeks, parseMonth, todayInSouthAfrica } from "@/lib/month-grid";
import { buttonStyles } from "@/components/ui-dark/button";
import { verifySession } from "@/lib/dal";
import { getAgendaItems, type AgendaItem } from "@/lib/agenda";
import { EventForm } from "@/components/calendar/event-form";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { deleteCalendarEvent } from "@/lib/actions/calendar";
import { ChevronDown, ChevronLeft, ChevronRight, CalendarClock, UserSquare2, FileText, CheckSquare, FolderKanban, Banknote, BellRing, Handshake } from "@/components/ui/icons";

export const metadata = { title: "Calendar" };

const KIND_ICON = {
  event: CalendarClock,
  invoice: FileText,
  task: CheckSquare,
  project: FolderKanban,
  payroll: Banknote,
  reminder: BellRing,
  deal: Handshake,
  leave: UserSquare2,
} as const;

const KIND_LABEL = {
  event: "Event",
  invoice: "Invoice due",
  task: "Task due",
  project: "Project due",
  payroll: "Payroll to pay",
  reminder: "Reminder",
  deal: "Deal expected to close",
  leave: "Leave",
} as const;

const KIND_COLOR = {
  event: "bg-cyan-400",
  invoice: "bg-amber-400",
  task: "bg-blue-400",
  project: "bg-violet-400",
  payroll: "bg-emerald-400",
  reminder: "bg-rose-400",
  deal: "bg-slate-300 light:bg-slate-500",
  leave: "bg-teal-400",
} as const;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Most entries shown on one day of the grid; the rest are in the list. */
const PER_DAY = 3;
/** Most late items listed on top. */
const LATE_SHOWN = 50;

const tab = (on: boolean) =>
  cn(
    "rounded-full px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
    on ? "bg-cyan-400 font-semibold text-[#0a1428]" : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100 light:hover:text-slate-900"
  );

/**
 * One month at a time, as a grid or as a list. Phones always get the list:
 * seven columns don't fit. What is past due and still open is listed first,
 * whichever month is open.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ error?: string; month?: string; view?: string }> }) {
  const { error, month: monthParam, view } = await searchParams;
  const session = await verifySession();
  const today = todayInSouthAfrica();
  const month = parseMonth(monthParam, today);
  const [from, to] = [addDays(month, -8), addDays(addMonths(month, 1), 8)];
  const overdue = { companyId: session.companyId, status: { in: ["SENT" as const, "OVERDUE" as const] }, dueDate: { lt: from } };
  const [items, older, olderCount] = await Promise.all([
    getAgendaItems(session.companyId, { from, to }),
    db.invoice.findMany({ where: overdue, orderBy: { dueDate: "asc" }, take: LATE_SHOWN, select: { id: true, invoiceNumber: true, dueDate: true, totalAmount: true, customer: { select: { name: true } } } }),
    db.invoice.count({ where: overdue }),
  ]);
  const listView = view === "list";
  const href = (m: Date, list = listView) => `/dashboard/calendar?month=${monthKey(m)}${list ? "&view=list" : ""}`;

  const byDay = new Map<string, AgendaItem[]>();
  for (const item of items) {
    const key = dayKey(item.date);
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }
  const weeks = monthWeeks(month);
  // On the grid, leave shows on every day of it; in the list, once.
  const onGrid = (d: Date) => {
    const key = dayKey(d);
    return [...items.filter((i) => i.until && dayKey(i.date) < key && dayKey(i.until) >= key), ...(byDay.get(key) ?? [])];
  };
  const monthDays = [...byDay.entries()].filter(([key]) => key.startsWith(monthKey(month)));
  // An own event or leave that has passed isn't late; an invoice or a task is.
  const thisMonth = monthKey(month) === monthKey(today);
  const recentlyLate = thisMonth ? items.filter((i) => i.kind !== "event" && i.kind !== "leave" && dayKey(i.date) < dayKey(today)) : [];
  const late: AgendaItem[] = [
    ...(thisMonth ? older.map((i) => ({ id: i.id, date: i.dueDate, title: `${i.invoiceNumber} · ${i.customer.name}`, subtitle: formatCurrency(i.totalAmount), kind: "invoice" as const, href: `/dashboard/invoicing/${i.id}` })) : []),
    ...recentlyLate,
  ];
  const lateCount = recentlyLate.length + (thisMonth ? olderCount : 0);
  const kinds = [...new Set(monthDays.flatMap(([, list]) => list.map((i) => i.kind)))];

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Calendar</h1>
      <p className="mt-1 text-sm text-slate-400 light:text-slate-500">Everything with a date across your business, plus any events you add.</p>

      <div className="mt-4 max-w-2xl">
        <ErrorBanner code={error} />
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] p-5 glass light:border-white/80">
        <EventForm />
      </div>

      {late.length > 0 && (
        <details className="group mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06]">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-medium text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 light:text-amber-800 [&::-webkit-details-marker]:hidden">
            {lateCount} past {lateCount === 1 ? "its" : "their"} date and still open
            <ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="space-y-2 px-5 pb-4">
            {late.slice(0, LATE_SHOWN).map((item) => (
              <AgendaRow key={`${item.kind}-${item.id}`} item={item} showDate />
            ))}
            {lateCount > LATE_SHOWN && (
              <li className="pt-1 text-sm text-slate-400 light:text-slate-600">
                The {LATE_SHOWN} oldest are shown. All late invoices are under{" "}
                <Link href="/dashboard/invoicing/owed" className="text-cyan-300 light:text-cyan-800">
                  Who owes you
                </Link>
                .
              </li>
            )}
          </ul>
        </details>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="min-w-[10.5rem] text-lg font-semibold text-slate-50 light:text-slate-900">{format(month, "MMMM yyyy")}</h2>
        <div className="flex items-center gap-1.5">
          <Link href={href(addMonths(month, -1))} aria-label="Previous month" className={buttonStyles("secondary", "sm")}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link href={href(today)} className={buttonStyles("secondary", "sm")}>
            Today
          </Link>
          <Link href={href(addMonths(month, 1))} aria-label="Next month" className={buttonStyles("secondary", "sm")}>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        <nav aria-label="View" className="ml-auto hidden gap-1 md:flex">
          <Link href={href(month, false)} aria-current={listView ? undefined : "page"} className={tab(!listView)}>
            Month
          </Link>
          <Link href={href(month, true)} aria-current={listView ? "page" : undefined} className={tab(listView)}>
            List
          </Link>
        </nav>
      </div>

      {!listView && (
        <div className="mt-4 hidden overflow-hidden rounded-2xl border border-white/[0.09] glass md:block light:border-white/80">
          <div className="grid grid-cols-7 border-b border-white/[0.06] text-xs font-medium text-slate-500 light:border-slate-200">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-3 py-2">
                {d}
              </div>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={dayKey(week[0])} className="grid grid-cols-7 border-b border-white/[0.06] last:border-0 light:border-slate-200">
              {week.map((d) => {
                const list = onGrid(d);
                const outside = d.getMonth() !== month.getMonth();
                const isToday = dayKey(d) === dayKey(today);
                return (
                  <div
                    key={dayKey(d)}
                    aria-current={isToday ? "date" : undefined}
                    className={cn("min-h-28 min-w-0 border-r border-white/[0.06] p-1.5 last:border-r-0 light:border-slate-200", outside && "opacity-40", isToday && "bg-cyan-400/[0.06]")}
                  >
                    <p
                      className={cn(
                        "mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums",
                        isToday ? "bg-cyan-400 font-semibold text-[#0a1428]" : "text-slate-400 light:text-slate-500"
                      )}
                    >
                      {d.getDate()}
                    </p>
                    <ul className="space-y-0.5">
                      {list.slice(0, list.length > PER_DAY ? PER_DAY - 1 : PER_DAY).map((item) => {
                        const entry = (
                          <>
                            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", KIND_COLOR[item.kind])} />
                            <span className="truncate">{item.title}</span>
                          </>
                        );
                        const style = "flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-slate-200 light:text-slate-700";
                        const hint = `${KIND_LABEL[item.kind]}: ${item.title}${item.subtitle ? `, ${item.subtitle}` : ""}`;
                        return (
                          <li key={`${item.kind}-${item.id}`} title={hint}>
                            {item.href ? (
                              <Link href={item.href} className={cn(style, "transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:hover:bg-slate-100")}>
                                {entry}
                              </Link>
                            ) : (
                              <span className={style}>{entry}</span>
                            )}
                          </li>
                        );
                      })}
                      {list.length > PER_DAY && (
                        <li>
                          <Link
                            href={`/dashboard/calendar?month=${monthKey(d)}&view=list#d${dayKey(d)}`}
                            className="block rounded-md px-1.5 py-1 text-xs text-cyan-300 hover:text-cyan-200 light:text-cyan-800"
                          >
                            {list.length - PER_DAY + 1} more
                          </Link>
                        </li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {!listView && kinds.length > 0 && (
        <ul className="mt-3 hidden flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 md:flex light:text-slate-500">
          {kinds.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", KIND_COLOR[k])} />
              {KIND_LABEL[k]}
            </li>
          ))}
        </ul>
      )}

      <div className={cn("mt-4 rounded-2xl border border-white/[0.09] glass light:border-white/80", !listView && "md:hidden")}>
        {monthDays.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Nothing in {format(month, "MMMM yyyy")}.</p>
        ) : (
          <div className="divide-y divide-white/[0.06] light:divide-slate-200">
            {monthDays.map(([key, dateItems]) => (
              <div key={key} id={`d${key}`} className="scroll-mt-24 px-5 py-4">
                <p className={cn("text-xs font-semibold uppercase tracking-wide", key === dayKey(today) ? "text-cyan-300 light:text-cyan-800" : "text-slate-500")}>
                  {key === dayKey(today) ? "Today, " : ""}
                  {formatWeekdayDate(dateItems[0].date)}
                </p>
                <ul className="mt-2 space-y-2">
                  {dateItems.map((item) => (
                    <AgendaRow key={`${item.kind}-${item.id}`} item={item} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AgendaRow({ item, showDate = false }: { item: AgendaItem; showDate?: boolean }) {
  const Icon = KIND_ICON[item.kind];
  const content = (
    <div className="flex items-center gap-3">
      <Icon className="h-4 w-4 shrink-0 text-slate-500" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-50 light:text-slate-900">{item.title}</p>
        <p className="text-xs text-slate-500">
          {[KIND_LABEL[item.kind], showDate && formatDate(item.date), item.subtitle].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
  );
  return (
    <li className="flex items-center justify-between gap-3">
      {item.href ? (
        <Link href={item.href} className="min-w-0 flex-1 transition-colors hover:opacity-80">
          {content}
        </Link>
      ) : (
        <div className="min-w-0 flex-1">{content}</div>
      )}
      {item.deletable && <DeleteButton action={deleteCalendarEvent.bind(null, item.id)} confirmMessage="Delete this event?" label="" />}
    </li>
  );
}
