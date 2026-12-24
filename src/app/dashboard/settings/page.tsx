import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { ErrorBanner } from "@/components/ui/error-banner";
import { buttonStyles } from "@/components/ui-dark/button";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { Input, Label } from "@/components/ui-dark/input";
import { updateCompanyProfile, updateCompanyLogo, removeCompanyLogo } from "@/lib/actions/company";
import { Building2, ImageIcon } from "@/components/ui/icons";
import { LogoUpload } from "@/components/settings/logo-upload";

export const metadata = { title: "Company settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { error, saved } = await searchParams;

  const company = await db.company.findUnique({
    where: { id: session.companyId },
    select: { name: true, industry: true, logoMimeType: true, logoData: true },
  });
  const hasLogo = Boolean(company?.logoMimeType);
  // Changes whenever the logo does, so the upload box starts fresh after each upload.
  const logoVersion = `${company?.logoData?.length ?? 0}-${error ?? ""}`;

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Company</h1>
        <p className="mt-1 text-sm text-slate-400 light:text-slate-500">Your company&apos;s name, industry and logo.</p>

        <div className="mt-4 space-y-3">
          {/* Logo problems show on the logo card instead. */}
          <ErrorBanner code={error?.startsWith("logo-") ? undefined : error} />
          {saved && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">
              Saved.
            </div>
          )}
        </div>

        <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-5 glass">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-8 shrink-0 items-center justify-center text-slate-300 [&>svg]:h-7 [&>svg]:w-7 light:text-slate-600">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-slate-50 light:text-slate-900">Company profile</p>
              <p className="text-sm text-slate-400 light:text-slate-500">
                Shown across invoices, reports, and emails sent on your behalf.
              </p>
            </div>
          </div>

          <form action={updateCompanyProfile} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="name">Company name</Label>
              <Input id="name" name="name" defaultValue={company?.name} required maxLength={200} />
            </div>
            <div>
              <Label htmlFor="industry">Industry</Label>
              <Input
                id="industry"
                name="industry"
                defaultValue={company?.industry ?? ""}
                placeholder="For example retail, butchery or manufacturing"
                maxLength={200}
              />
            </div>
            <SubmitButton pendingText="Saving...">Save</SubmitButton>
          </form>
        </div>

        <div className="mt-4 rounded-2xl border border-white/[0.09] light:border-white/80 p-5 glass">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-8 shrink-0 items-center justify-center text-slate-300 [&>svg]:h-7 [&>svg]:w-7 light:text-slate-600">
              <ImageIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-slate-50 light:text-slate-900">Company logo</p>
              <p className="text-sm text-slate-400 light:text-slate-500">
                Shown on invoices, payslips, business reports and customer emails instead of the AIBOS mark.
              </p>
            </div>
          </div>

          {hasLogo && (
            <div className="mt-4 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/company-logo/${session.companyId}?v=${company?.logoData?.length ?? 0}`}
                alt="Current company logo"
                className="h-16 w-16 rounded-md border border-white/[0.06] light:border-slate-200 object-contain bg-white p-1"
              />
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-50 light:text-slate-900">Current logo</p>
                <p className="text-xs text-slate-400 light:text-slate-500">Upload a new one below to replace it.</p>
              </div>
              <form action={removeCompanyLogo}>
                <SubmitButton variant="ghost" pendingText="Removing...">
                  Remove
                </SubmitButton>
              </form>
            </div>
          )}

          <LogoUpload key={logoVersion} action={updateCompanyLogo} hasLogo={hasLogo} serverError={error?.startsWith("logo-") ? error : undefined} />
        </div>

        {session.role === "OWNER" && (
          <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-5 glass">
            <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Data backup</h2>
            <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
              Download every business record your company owns in one file: customers, sales, invoices and
              payments, stock at every branch, purchasing, accounting, payroll, projects and more. Uploaded
              files are listed by name only. Passwords and connected Google accounts are never included.
              Keep a copy somewhere safe, for example once a month.
            </p>
            <a
              href="/api/export/backup"
              className={buttonStyles("secondary", "md", "mt-4")}
            >
              Download full backup
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
