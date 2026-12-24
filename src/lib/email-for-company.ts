import "server-only";
import { db } from "@/lib/db";
import { hasFeature } from "@/lib/plan-limits";
import { emailServiceReady, sendEmail, type EmailAttachment } from "@/lib/email";
import { sendGmailMessage } from "@/lib/google-mail";
import { googleAccessToken } from "@/lib/google-token";

/** Prepends the company's custom logo (if one is configured) to outgoing
 * email HTML, so white-labeling covers what a customer/employee actually
 * sees in their inbox, not just downloaded PDFs. Silently no-ops without
 * APP_BASE_URL — an email client needs an absolute image URL, and branding
 * is a nice-to-have that must never block a send. */
async function withLogoHeader(companyId: string, html: string): Promise<string> {
  const base = process.env.APP_BASE_URL;
  if (!base) return html;

  const company = await db.company.findUnique({ where: { id: companyId }, select: { logoMimeType: true } });
  if (!company?.logoMimeType) return html;

  return `<img src="${base}/api/company-logo/${companyId}" alt="" style="height:40px;margin-bottom:16px;display:block;" />${html}`;
}

/** Whether an email for this company would leave at all: AIBOS's own email
 * service is set up, or the company connected its Gmail. */
export async function canEmailForCompany(companyId: string): Promise<boolean> {
  if (await emailServiceReady()) return true;
  return (await hasFeature(companyId, "integrations")) && (await db.googleIntegration.count({ where: { companyId } })) > 0;
}

export async function sendEmailForCompany(
  companyId: string,
  { to, subject, html, attachments }: { to: string; subject: string; html: string; attachments?: EmailAttachment[] }
) {
  html = await withLogoHeader(companyId, html);

  // A connected Gmail is only used on plans with Integrations (Starter and
  // up); otherwise mail goes through the app's default provider.
  const integration = (await hasFeature(companyId, "integrations"))
    ? await db.googleIntegration.findUnique({ where: { companyId } })
    : null;

  if (!integration) {
    return sendEmail({ to, subject, html, attachments });
  }

  const accessToken = await googleAccessToken(integration);

  await sendGmailMessage({ accessToken, from: integration.email, to, subject, html, attachments });
}
