import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { deviceName, visitorIp } from "@/lib/device";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/* The database writes its own audit log (the aibos_log_change trigger). It
   sees every change, but not who asked for it, so each change is sent along
   with the person, address and device, in the same transaction. */

type Actor = { userId: string; companyId: string; name: string; ip: string; device: string };

/** The signed in person behind this request; null for the timer, sign up
 * and other work nobody signed in for. */
async function currentActor(): Promise<Actor | null> {
  try {
    const { headers } = await import("next/headers");
    const { getSessionPayload } = await import("@/lib/session");
    const session = await getSessionPayload();
    if (!session?.userId) return null;
    const h = await headers();
    return {
      userId: session.userId,
      companyId: session.companyId,
      name: session.name,
      ip: visitorIp(h),
      device: deviceName(h.get("user-agent")),
    };
  } catch {
    return null; // outside a request
  }
}

// true: only until this transaction ends, so it never leaks to the next
// request that gets the same connection.
const nameActor = (a: Actor) =>
  Prisma.sql`SELECT set_config('aibos.user', ${a.userId}, true), set_config('aibos.company', ${a.companyId}, true), set_config('aibos.name', ${a.name}, true), set_config('aibos.ip', ${a.ip}, true), set_config('aibos.device', ${a.device}, true)`;

const WRITES = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]);

/** Set while a transaction that already named its person is running. */
const named = new AsyncLocalStorage<true>();

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set");
  }
  const base = new PrismaClient({ adapter: new PrismaPg(connectionString) });

  const extended = base.$extends({
    query: {
      $allModels: {
        async $allOperations({ operation, args, query }) {
          if (!WRITES.has(operation) || named.getStore()) return query(args);
          const actor = await currentActor();
          if (!actor) return query(args);
          const [, result] = await base.$transaction([base.$executeRaw(nameActor(actor)), query(args) as Prisma.PrismaPromise<unknown>]);
          return result;
        },
      },
    },
  });

  async function transaction(work: unknown, options?: object) {
    const actor = await currentActor();
    return named.run(true, async () => {
      if (typeof work === "function") {
        return extended.$transaction(async (tx) => {
          if (actor) await tx.$executeRaw(nameActor(actor));
          return work(tx);
        }, options);
      }
      const steps = work as Prisma.PrismaPromise<unknown>[];
      if (!actor) return extended.$transaction(steps, options);
      return (await extended.$transaction([extended.$executeRaw(nameActor(actor)), ...steps], options)).slice(1);
    });
  }

  return new Proxy(extended, {
    get: (target, key) => (key === "$transaction" ? transaction : Reflect.get(target, key)),
  }) as unknown as PrismaClient;
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
