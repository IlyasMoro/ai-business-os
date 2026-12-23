import { SettingsTabs } from "@/components/settings/settings-tabs";
import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { ErrorBanner } from "@/components/ui/error-banner";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { disconnectGoogle, sendTestEmail } from "@/lib/actions/integrations";
import { Mail } from "@/components/ui/icons";
import { buttonStyles } from "@/components/ui-dark/button";

export const metadata = { title: "Integrations" };

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; connected?: string; testsent?: string }>;
}) {
  const { error, connected, testsent } = await searchParams;
  const session = await requireRole(["OWNER", "ADMIN"]);

  const integration = await db.googleIntegration.findUnique({
    where: { companyId: session.companyId },
  });

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <SettingsTabs role={session.role} current="/dashboard/integrations" />
        <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Integrations</h1>
        <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
          Connect the accounts you already use, so AIBOS can send and record on your behalf.
        </p>

        <div className="mt-4">
          <ErrorBanner code={error} />
          {connected && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              Gmail connected successfully.
            </div>
          )}
          {testsent && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              Test email sent. Check your inbox.
            </div>
          )}
        </div>

        <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-5 glass">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-8 shrink-0 items-center justify-center text-slate-300 [&>svg]:h-7 [&>svg]:w-7 light:text-slate-600">
                <Mail className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-slate-50 light:text-slate-900">Gmail</p>
                {integration ? (
                  <p className="text-sm text-emerald-400 light:text-emerald-700">Connected as {integration.email}</p>
                ) : (
                  <p className="text-sm text-slate-400 light:text-slate-500">
                    Not connected. Connect it so quotes, invoices and reminders go out from your own address.
                  </p>
                )}
              </div>
            </div>

            {integration ? (
              <form action={disconnectGoogle}>
                <SubmitButton variant="ghost" pendingText="Disconnecting...">
                  Disconnect
                </SubmitButton>
              </form>
            ) : (
              <a
                href="/api/integrations/google/connect"
                className={buttonStyles("primary")}
              >
                Connect
              </a>
            )}
          </div>

          {integration && (
            <form action={sendTestEmail} className="mt-4 border-t border-white/[0.06] light:border-slate-200 pt-4">
              <SubmitButton variant="secondary" pendingText="Sending...">
                Send test email
              </SubmitButton>
            </form>
          )}
          <p className="mt-4 text-sm text-slate-400 light:text-slate-500">
            Want customer emails logged on their history?{" "}
            <Link href="/dashboard/crm/settings#email-logging" className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
              Turn on email logging in the CRM settings
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
