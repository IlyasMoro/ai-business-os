import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { AutomationToggle } from "@/components/automation/automation-toggle";
import { ReportFrequencySelect } from "@/components/automation/report-frequency-select";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { Input, Label } from "@/components/ui-dark/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { runAutomationsNow, updateWebhookUrl, clearWebhookUrl, sendTestWebhook } from "@/lib/actions/automation";
import Link from "next/link";
import { canEmailForCompany } from "@/lib/email-for-company";
import { AlertTriangle, Webhook } from "@/components/ui/icons";

export const metadata = { title: "Automation" };

export default async function AutomationPage({
  searchParams,
}: {
  searchParams: Promise<{ ran?: string; error?: string; saved?: string; webhooktested?: string }>;
}) {
  const { ran, error, saved, webhooktested } = await searchParams;
  const session = await requireRole(["OWNER", "ADMIN"]);

  const settings = await db.automationSettings.findUnique({
    where: { companyId: session.companyId },
  });

  const canEmail = await canEmailForCompany(session.companyId);

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Automation rules</h1>
        <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
          Rules that run automatically against your data. Stock transfers and purchase orders they draft wait for an owner or admin to approve them.
        </p>

        <div className="mt-4 space-y-3">
          <ErrorBanner code={error} />
          {ran && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              Automations ran successfully.
            </div>
          )}
          {saved && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              Saved.
            </div>
          )}
          {webhooktested && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              Test notification sent.
            </div>
          )}
        </div>

        {!canEmail && (
          <p className="mt-6 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200 light:text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              AIBOS can&apos;t send email yet, so the rules marked &quot;Needs email&quot; won&apos;t send anything until it can. The rest work.{" "}
              <Link href="/dashboard/integrations" className="underline underline-offset-2">
                See Integrations
              </Link>
            </span>
          </p>
        )}

        <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-5 glass">
          <div className="divide-y divide-white/[0.06] light:divide-slate-200">
            <AutomationToggle
              toggleKey="overdueInvoiceReminders"
              needsEmail={!canEmail}
              enabled={settings?.overdueInvoiceReminders ?? false}
              label="Overdue invoice reminders"
              description="Email customers automatically when an invoice is overdue (at most once per day per invoice)."
            />
            <AutomationToggle
              toggleKey="lowStockReorder"
              enabled={settings?.lowStockReorder ?? false}
              label="Low stock restocking"
              description="When a branch runs low, drafts a transfer from a branch with spare stock first, then a purchase order for anything still missing. Every draft waits for an owner or admin to approve it."
            />
            <AutomationToggle
              toggleKey="staleTicketEscalation"
              enabled={settings?.staleTicketEscalation ?? false}
              label="Stale ticket escalation"
              description="Raises a support ticket to high priority once it has been open for more than 48 hours."
            />
            <AutomationToggle
              toggleKey="staleLeadCleanup"
              enabled={settings?.staleLeadCleanup ?? false}
              label="Stale lead cleanup"
              description="Marks a lead inactive after 30 days without an order."
            />
            <AutomationToggle
              toggleKey="creditLimitWarnings"
              needsEmail={!canEmail}
              enabled={settings?.creditLimitWarnings ?? false}
              label="Credit limit warnings"
              description="Email every Owner and Admin once a customer's outstanding balance reaches 90% of their credit limit, before an order actually gets blocked."
            />
            <AutomationToggle
              toggleKey="draftInvoiceOnFulfil"
              enabled={settings?.draftInvoiceOnFulfil ?? false}
              label="Draft invoice when an order is fulfilled"
              description="Fulfilling a sales order creates its draft invoice with the same lines and prices. Nothing is sent until someone sends it."
            />
            <AutomationToggle
              toggleKey="lateOrderAlerts"
              needsEmail={!canEmail}
              enabled={settings?.lateOrderAlerts ?? false}
              label="Late order alerts"
              description="Once a day, email every Owner and Admin the purchase orders past their expected date and the confirmed sales orders not fulfilled after 7 days. They also show in the bell."
            />
            <AutomationToggle
              toggleKey="lotExpiryAlerts"
              needsEmail={!canEmail}
              enabled={settings?.lotExpiryAlerts ?? false}
              label="Stock expiry alerts"
              description="Once a day, email every Owner and Admin the lots that have expired or expire within your Inventory warning window. They also show in the bell."
            />
            <ReportFrequencySelect needsEmail={!canEmail} value={settings?.reportFrequency ?? "OFF"} />
          </div>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          These rules and the scheduled report are checked every 15 minutes, whether or not anyone is signed in.
        </p>

        <form action={runAutomationsNow} className="mt-6">
          <SubmitButton variant="secondary" pendingText="Running...">
            Run automations now
          </SubmitButton>
        </form>

        <div id="alerts" className="mt-8 scroll-mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-5 glass">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-8 shrink-0 items-center justify-center text-slate-300 [&>svg]:h-7 [&>svg]:w-7 light:text-slate-600">
              <Webhook className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-slate-50 light:text-slate-900">Send alerts to other systems</p>
              <p className="text-sm text-slate-400 light:text-slate-500">
                Sends a message to another system whenever one of the rules above runs, and for every
                new support ticket. Paste the webhook address from Slack, Zapier, Make or your own
                software.
              </p>
            </div>
          </div>

          <form action={updateWebhookUrl} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="webhookUrl">Webhook address</Label>
              <Input
                id="webhookUrl"
                name="webhookUrl"
                type="password"
                placeholder={settings?.webhookUrl ? "•••••••••••••••• (configured, leave blank to keep)" : "https://hooks.slack.com/services/..."}
                autoComplete="off"
              />
            </div>
            <SubmitButton pendingText="Saving...">Save</SubmitButton>
          </form>

          {settings?.webhookUrl && (
            <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] light:border-slate-200 pt-4">
              <form action={sendTestWebhook}>
                <SubmitButton variant="secondary" pendingText="Sending...">
                  Send test notification
                </SubmitButton>
              </form>
              <form action={clearWebhookUrl}>
                <SubmitButton variant="ghost" pendingText="Clearing...">
                  Clear
                </SubmitButton>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
