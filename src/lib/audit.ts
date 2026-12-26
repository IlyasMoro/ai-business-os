import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { deviceName, visitorIp } from "@/lib/device";

/** A line in the short activity feed. The full history, with old and new
 * values, is written by the database itself (ChangeLog). */
export async function logAudit(
  companyId: string,
  userId: string,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Record<string, unknown>
) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  await db.auditLog.create({
    data: {
      companyId,
      userId: user ? userId : null,
      userName: user?.name,
      action,
      entityType,
      entityId,
      metadata: metadata ? JSON.stringify(metadata) : undefined,
    },
  });
}

type Person = { id: string; companyId: string; name: string };

/** Something that happened without changing a record: a sign in, a wrong
 * password, a download. Never stops the thing itself from working. */
export async function logEvent(action: "LOGIN" | "LOGIN_FAILED" | "LOGIN_LOCKED" | "EXPORT", person: Person, label: string) {
  try {
    const h = await headers();
    await db.changeLog.create({
      data: {
        action,
        entity: action === "EXPORT" ? "Export" : "User",
        entityId: action === "EXPORT" ? null : person.id,
        label,
        companyId: person.companyId,
        userId: person.id,
        userName: person.name,
        ip: visitorIp(h) || null,
        device: deviceName(h.get("user-agent")),
      },
    });
  } catch (e) {
    console.error("[audit] event not recorded:", e);
  }
}
