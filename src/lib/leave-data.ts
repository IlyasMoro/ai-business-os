import "server-only";
import { db } from "@/lib/db";
import { legalMinimum, type LeaveRules } from "@/lib/leave";

export async function getLeaveRules(companyId: string): Promise<LeaveRules> {
  const s = await db.leaveSettings.findUnique({ where: { companyId }, select: { daysPerWeek: true, annualDays: true, sickDays: true, familyDays: true } });
  return s ?? legalMinimum(5);
}
