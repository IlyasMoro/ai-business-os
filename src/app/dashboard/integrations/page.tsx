import Link from "next/link";
import { requireRole, getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { ErrorBanner } from "@/components/ui/error-banner";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { disconnectGoogle, sendTestEmail } from "@/lib/actions/integrations";
import { FileText, Mail, MessageCircle, UserPlus, Webhook, type Icon } from "@/components/ui/icons";
import { buttonStyles } from "@/components/ui-dark/button";
import { Badge, type Tone } from "@/components/ui-dark/badge";
import { emailServiceReady } from "@/lib/email";
import { googleReady } from "@/lib/google-oauth";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { getCompanyPlan } from "@/lib/plan-limits";
import { FEATURE_MIN_PLAN, planAllows, planById, type PlanFeature } from "@/lib/plans";

export const metadata = { title: "Integrations" };

type Status = { label: string; tone: Tone };
const ON: Status = { label: "On", tone: "green" };
const OFF: Status = { label: "Off", tone: "slate" };
const NOT_YET: Status = { label: "Not available yet", tone: "yellow" };

/** One connection: what it does, whether it works right now, and one thing to press. */
function Connection({
  icon: Icon,
  name,
  about,
  status,
  children,
}: {
  icon: Icon;
  name: string;
  about: React.ReactNode;
  status: Status;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <Icon aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-slate-300 light:text-slate-600" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-semibold text-slate-50 light:text-slate-900">
            {name}
            <Badge tone={status.tone} className="font-medium">
              {status.label}
            </Badge>
          </p>
          <p className="mt-0.5 text-sm text-slate-400 light:text-slate-500">{about}</p>
        </div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2 pl-[2.375rem] sm:pl-0">{children}</div>}
    </li>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2.5 text-sm font-semibold text-slate-300 light:text-slate-600">{title}</h2>
      <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.09] glass light:divide-slate-200 light:border-white/80">{children}</ul>
    </section>
  );
}

/** Everything AIBOS can connect to, in one place, each with its real state:
 * nothing here offers a button that can't work. */
export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; connected?: string; testsent?: string }>;
}) {
  const { error, connected, testsent } = await searchParams;
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = session;

  const [user, plan, gmail, crm, automation, partners, emailReady] = await Promise.all([
    getCurrentUser(),
    getCompanyPlan(companyId),
    db.googleIntegration.findUnique({ where: { companyId }, select: { email: true } }),
    db.crmSettings.findUnique({ where: { companyId }, select: { formToken: true } }),
    db.automationSettings.findUnique({ where: { companyId }, select: { webhookUrl: true } }),
    db.ediPartner.count({ where: { companyId } }),
    emailServiceReady(),
  ]);
  const admin = isPlatformAdmin(user.email);
  const needs = (feature: PlanFeature): Status => ({ label: `${planById(FEATURE_MIN_PLAN[feature]).name} plan`, tone: "blue" });
  const alertsAllowed = planAllows(plan, "automation");
  const ediAllowed = planAllows(plan, "edi");
  const link = (href: string, label: string) => (
    <Link href={href} className={buttonStyles("secondary")}>
      {label}
    </Link>
  );

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Integrations</h1>
        <p className="mt-1 text-sm text-slate-400 light:text-slate-500">Everything AIBOS can connect to, and whether it is working.</p>

        <div className="mt-4 empty:hidden">
          <ErrorBanner code={error} />
          {(connected || testsent) && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              {connected ? "Gmail connected successfully." : "Test email sent. Check your inbox."}
            </div>
          )}
        </div>

        <Group title="Email">
          <Connection
            icon={Mail}
            name="Emails from AIBOS"
            status={emailReady ? ON : NOT_YET}
            about={
              emailReady
                ? "Quotes, invoices and reminders are sent for you. Nothing to set up."
                : admin
                  ? "Nothing can be sent yet. Add the email service key and your sender address to turn it on for every company."
                  : "AIBOS can't send email for you yet. Download the PDF and send it yourself, or use WhatsApp."
            }
          >
            {!emailReady && admin && link("/dashboard/platform-settings", "Set up")}
          </Connection>
          <Connection
            icon={Mail}
            name="Your own Gmail"
            status={gmail ? { label: "Connected", tone: "green" } : googleReady() ? { label: "Not connected", tone: "slate" } : NOT_YET}
            about={
              gmail
                ? `Quotes, invoices and reminders go out from ${gmail.email}.`
                : googleReady()
                  ? "Send quotes, invoices and reminders from your own address."
                  : admin
                    ? "Needs a Google key first: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server."
                    : "Soon you can send quotes and invoices from your own address."
            }
          >
            {gmail ? (
              <>
                {link("/dashboard/crm/settings#email-logging", "Email logging")}
                <form action={sendTestEmail}>
                  <SubmitButton variant="secondary" pendingText="Sending...">
                    Send test email
                  </SubmitButton>
                </form>
                <form action={disconnectGoogle}>
                  <SubmitButton variant="ghost" pendingText="Disconnecting...">
                    Disconnect
                  </SubmitButton>
                </form>
              </>
            ) : (
              googleReady() && (
                <a href="/api/integrations/google/connect" className={buttonStyles("primary")}>
                  Connect
                </a>
              )
            )}
          </Connection>
        </Group>

        <Group title="Customers">
          <Connection icon={MessageCircle} name="WhatsApp" status={ON} about="Open a chat with a ready written message from any customer, deal or quote. It only needs their phone number.">
            {link("/dashboard/crm/settings#whatsapp", "Settings")}
          </Connection>
          <Connection
            icon={UserPlus}
            name="Contact form for your website"
            status={crm?.formToken ? ON : OFF}
            about="Put the form on your website or share its link. Every message becomes a new lead."
          >
            {link("/dashboard/crm/settings#lead-form", crm?.formToken ? "Settings" : "Set up")}
          </Connection>
        </Group>

        <Group title="Other systems">
          <Connection
            icon={Webhook}
            name="Slack, Zapier and Make"
            status={!alertsAllowed ? needs("automation") : automation?.webhookUrl ? ON : OFF}
            about="Get a message there for every new support ticket, and when an automation rule runs."
          >
            {alertsAllowed ? link("/dashboard/automation#alerts", automation?.webhookUrl ? "Settings" : "Set up") : link("/dashboard/billing", "See plans")}
          </Connection>
          <Connection
            icon={FileText}
            name="Big retailers and suppliers (EDI)"
            status={!ediAllowed ? needs("edi") : partners > 0 ? { label: `${partners} ${partners === 1 ? "partner" : "partners"}`, tone: "green" } : OFF}
            about="Exchange orders, delivery notices and invoices as EDI files instead of typing them."
          >
            {ediAllowed ? link(partners > 0 ? "/dashboard/edi" : "/dashboard/edi/partners", partners > 0 ? "Open" : "Set up") : link("/dashboard/billing", "See plans")}
          </Connection>
        </Group>
      </div>
    </div>
  );
}
