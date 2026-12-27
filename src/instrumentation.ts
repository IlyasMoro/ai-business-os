import type { Instrumentation } from "next";

const RUN_INTERVAL_MS = 15 * 60 * 1000;
const INITIAL_DELAY_MS = 30 * 1000;

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { runAutomations } = await import("@/lib/automations");

  const { reportError } = await import("@/lib/error-alarm");

  const { backupIfDue } = await import("@/lib/backup");

  const run = () => {
    backupIfDue().catch((err) => {
      console.error("[backup] failed:", err);
      return reportError("background", err, { place: "Backup" });
    });
    runAutomations().catch((err) => {
      console.error("[automations] scheduled run failed:", err);
      return reportError("background", err, { place: "Automations" });
    });
  };

  setTimeout(() => {
    run();
    setInterval(run, RUN_INTERVAL_MS);
  }, INITIAL_DELAY_MS);
}

/** Next calls this for every error while making a page or running an action. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/error-alarm");
  const { decrypt } = await import("@/lib/session");
  const cookies = request.headers.cookie;
  const token = /(?:^|;\s*)session=([^;]+)/.exec((Array.isArray(cookies) ? cookies.join(";") : cookies) ?? "")?.[1];
  const session = token ? await decrypt(token).catch(() => undefined) : undefined;
  await reportError("server", error, { place: request.path || context.routePath, companyId: session?.companyId as string | undefined });
};
