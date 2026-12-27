import { formatCurrency, formatDate } from "@/lib/utils";
import "server-only";
import { db } from "@/lib/db";

export type AgendaItem = {
  id: string;
  date: Date;
  title: string;
  subtitle?: string;
  kind: "event" | "invoice" | "task" | "project" | "payroll" | "reminder" | "deal" | "leave";
  /** Last day, for something that lasts more than one. */
  until?: Date;
  href?: string;
  deletable?: boolean;
};

/** Every dated item across the business: calendar events, invoice due
 * dates, task due dates, project due dates, draft payroll periods, open CRM
 * reminders, the expected close dates of open deals and approved leave.
 * Shared by the Calendar page (shows everything) and the dashboard
 * Overview page (filters to what's coming up soon). */
export async function getAgendaItems(companyId: string, invoicesDue: { from?: Date; to: Date; take?: number }): Promise<AgendaItem[]> {
  const [events, invoices, tasks, projects, payrollRuns, reminders, deals, leave] = await Promise.all([
    db.calendarEvent.findMany({
      where: { companyId },
      orderBy: { startAt: "asc" },
    }),
    db.invoice.findMany({
      // There can be thousands of these, so only the days that are shown.
      where: { companyId, status: { in: ["SENT", "OVERDUE"] }, dueDate: { gte: invoicesDue.from, lte: invoicesDue.to } },
      orderBy: { dueDate: "asc" },
      take: invoicesDue.take,
      select: { id: true, invoiceNumber: true, dueDate: true, totalAmount: true, customer: { select: { name: true } } },
    }),
    db.task.findMany({
      where: {
        project: { companyId },
        status: { in: ["TODO", "IN_PROGRESS"] },
        dueDate: { not: null },
      },
      include: { project: { select: { id: true, name: true } } },
    }),
    db.project.findMany({
      where: { companyId, status: "ACTIVE", dueDate: { not: null } },
    }),
    db.payrollRun.findMany({
      where: { companyId, status: "DRAFT" },
    }),
    db.followUp.findMany({
      where: { companyId, doneAt: null },
      include: { customer: { select: { id: true, name: true } }, assignee: { select: { name: true } } },
    }),
    db.deal.findMany({
      where: { companyId, stage: { in: ["NEW", "QUALIFIED", "PROPOSAL", "NEGOTIATION"] }, expectedClose: { not: null } },
      include: { customer: { select: { name: true } } },
    }),
    db.leaveRequest.findMany({
      where: { companyId, status: "APPROVED" },
      include: { employee: { select: { name: true } } },
    }),
  ]);

  const items: AgendaItem[] = [
    ...events.map((e) => ({
      id: e.id,
      date: e.startAt,
      title: e.title,
      subtitle: e.description ?? undefined,
      kind: "event" as const,
      deletable: true,
    })),
    ...invoices.map((i) => ({
      id: i.id,
      date: i.dueDate,
      title: `${i.invoiceNumber} · ${i.customer.name}`,
      subtitle: `${formatCurrency(i.totalAmount)}`,
      kind: "invoice" as const,
      href: `/dashboard/invoicing/${i.id}`,
    })),
    ...tasks.map((t) => ({
      id: t.id,
      date: t.dueDate!,
      title: t.title,
      subtitle: t.project.name,
      kind: "task" as const,
      href: `/dashboard/projects/${t.project.id}`,
    })),
    ...projects.map((p) => ({
      id: p.id,
      date: p.dueDate!,
      title: p.name,
      kind: "project" as const,
      href: `/dashboard/projects/${p.id}`,
    })),
    ...payrollRuns.map((r) => ({
      id: r.id,
      date: r.periodEnd,
      title: `Payroll period ending ${formatDate(r.periodEnd)}`,
      kind: "payroll" as const,
      href: `/dashboard/payroll/${r.id}`,
    })),
    ...reminders.map((f) => ({
      id: f.id,
      date: f.dueAt,
      title: f.title,
      subtitle: [f.customer.name, f.assignee?.name].filter(Boolean).join(" · "),
      kind: "reminder" as const,
      href: `/dashboard/crm/${f.customer.id}`,
    })),
    ...deals.map((d) => ({
      id: d.id,
      date: d.expectedClose!,
      title: d.title,
      subtitle: `${d.customer.name} · ${formatCurrency(d.value, { cents: false })}`,
      kind: "deal" as const,
      href: `/dashboard/crm/deals/${d.id}`,
    })),
    // Only that someone is away. Why (sick, family) is between them and HR.
    ...leave.map((l) => ({
      id: l.id,
      date: l.startDate,
      until: l.endDate,
      title: `${l.employee.name} is away`,
      subtitle: l.endDate > l.startDate ? `Until ${formatDate(l.endDate)}` : undefined,
      kind: "leave" as const,
    })),
  ];

  return items.sort((a, b) => a.date.getTime() - b.date.getTime());
}
