"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { logAudit } from "@/lib/audit";
import { formatDate } from "@/lib/utils";
import { LEAVE_TYPES } from "@/lib/leave";

const PAGE = "/dashboard/hr/leave";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((v) => new Date(v))
  .refine((d) => !Number.isNaN(d.getTime()));

const LeaveSchema = z.object({
  employeeId: z.string().min(1),
  type: z.enum(LEAVE_TYPES),
  startDate: day,
  endDate: day,
  days: z.coerce.number().positive().max(400),
  note: z.string().trim().max(500).optional(),
  approved: z.boolean(),
});

export type LeaveFormState = { message?: string; saved?: string } | undefined;

function refresh(employeeId: string) {
  revalidatePath(PAGE);
  revalidatePath(`/dashboard/hr/${employeeId}`);
  revalidatePath("/dashboard/calendar");
}

export async function addLeave(_state: LeaveFormState, formData: FormData): Promise<LeaveFormState> {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const parsed = LeaveSchema.safeParse({
    employeeId: formData.get("employeeId"),
    type: formData.get("type"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    days: formData.get("days"),
    note: formData.get("note") || undefined,
    approved: formData.get("status") === "APPROVED",
  });
  if (!parsed.success) return { message: "Choose an employee and both dates, and check the number of days." };
  const { approved, ...leave } = parsed.data;
  if (leave.endDate < leave.startDate) return { message: "The last day is before the first day." };
  const calendarDays = (leave.endDate.getTime() - leave.startDate.getTime()) / 86_400_000 + 1;
  if (leave.days > calendarDays) return { message: `Those dates cover ${calendarDays} ${calendarDays === 1 ? "day" : "days"}, so it can't take more than that.` };

  const employee = await db.employee.findUnique({
    where: { id: leave.employeeId, companyId: session.companyId, ...(await lockedWhere()) },
    select: { name: true },
  });
  if (!employee) return { message: "Choose an employee." };

  const clash = await db.leaveRequest.findFirst({
    where: {
      companyId: session.companyId,
      employeeId: leave.employeeId,
      status: { not: "DECLINED" },
      startDate: { lte: leave.endDate },
      endDate: { gte: leave.startDate },
    },
    select: { startDate: true, endDate: true },
  });
  if (clash) return { message: `${employee.name} already has leave from ${formatDate(clash.startDate)} to ${formatDate(clash.endDate)}.` };

  const created = await db.leaveRequest.create({
    data: { ...leave, status: approved ? "APPROVED" : "REQUESTED", companyId: session.companyId },
    select: { id: true },
  });
  // The kind of leave stays out of the log: sick leave is health information.
  await logAudit(session.companyId, session.userId, "leave.added", "LeaveRequest", created.id, { status: approved ? "APPROVED" : "REQUESTED" });
  refresh(leave.employeeId);
  return { saved: `Saved for ${employee.name}.` };
}

async function ownLeave(companyId: string, id: string) {
  const leave = await db.leaveRequest.findFirst({ where: { id, companyId, employee: await lockedWhere() }, select: { id: true, employeeId: true } });
  if (!leave) redirect(`${PAGE}?error=invalid`);
  return leave;
}

export async function decideLeave(id: string, status: "APPROVED" | "DECLINED") {
  const session = await requireRole(["OWNER", "ADMIN"]);
  if (status !== "APPROVED" && status !== "DECLINED") return;
  const leave = await ownLeave(session.companyId, id);
  await db.leaveRequest.update({ where: { id: leave.id, companyId: session.companyId }, data: { status } });
  await logAudit(session.companyId, session.userId, "leave.decided", "LeaveRequest", leave.id, { status });
  refresh(leave.employeeId);
}

export async function deleteLeave(id: string) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const leave = await ownLeave(session.companyId, id);
  await db.leaveRequest.delete({ where: { id: leave.id, companyId: session.companyId } });
  await logAudit(session.companyId, session.userId, "leave.deleted", "LeaveRequest", leave.id, {});
  refresh(leave.employeeId);
}

const RulesSchema = z.object({
  daysPerWeek: z.coerce.number().refine((n) => n === 5 || n === 6),
  annualDays: z.coerce.number().min(0).max(100),
  sickDays: z.coerce.number().min(0).max(200),
  familyDays: z.coerce.number().min(0).max(60),
});

export async function saveLeaveRules(formData: FormData) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const parsed = RulesSchema.safeParse(Object.fromEntries(["daysPerWeek", "annualDays", "sickDays", "familyDays"].map((k) => [k, formData.get(k)])));
  if (!parsed.success) redirect(`${PAGE}?error=invalid`);
  await db.leaveSettings.upsert({
    where: { companyId: session.companyId },
    update: parsed.data,
    create: { ...parsed.data, companyId: session.companyId },
  });
  await logAudit(session.companyId, session.userId, "leave.rules_changed", "LeaveSettings", session.companyId, parsed.data);
  revalidatePath("/dashboard/hr", "layout");
  redirect(`${PAGE}?saved=1`);
}
