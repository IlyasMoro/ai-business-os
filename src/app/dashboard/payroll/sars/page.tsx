import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { certificates, monthlyFigures, sarsEmployer, sarsYears } from "@/lib/sars-data";
import { emp201Due, employerProblems, personProblems, taxYearRange } from "@/lib/sars";
import { paySars, removeSarsPayment } from "@/lib/actions/sars";
import { CURRENCY_PREFIX, formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { VIZ } from "@/components/dash-viz/colors";
import { bodyRow, headRow, link, Notice, PageFrame, Panel, strong, td, tdNum, th, thNum } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Badge } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Input, Label } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { AlertTriangle, Banknote, CalendarClock, Download } from "@/components/ui/icons";

export const metadata = { title: "SARS" };

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const SAVED: Record<string, string> = { company: "Your SARS details are saved.", employee: "The tax details are saved.", payment: "The payment to SARS is recorded." };

export default async function SarsPage({ searchParams }: { searchParams: Promise<{ why?: string; saved?: string; pay?: string; year?: string; half?: string }> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const { why, saved, pay, year: rawYear, half } = await searchParams;
  const now = new Date();
  const { employer, paysSdl } = await sarsEmployer(companyId);
  const [months, years] = await Promise.all([monthlyFigures(companyId, paysSdl), sarsYears(companyId)]);
  const year = years.includes(Number(rawYear)) ? Number(rawYear) : years[0];
  const interim = half === "1";
  const cert = year ? await certificates(companyId, year, interim) : null;

  const open = months.filter((m) => !m.payment && m.total > 0);
  const late = open.filter((m) => emp201Due(m.month).getTime() + 86_400_000 < now.getTime());
  const next = open.at(-1);
  const paying = months.find((m) => m.month === pay && !m.payment);
  const bossMissing = employerProblems(employer);
  const rows = (cert?.list ?? []).map((c) => ({ c, missing: personProblems(c) }));
  const ready = bossMissing.length === 0 && rows.length > 0 && rows.every((r) => r.missing.length === 0);
  const over = year ? taxYearRange(year).to.getTime() + 86_400_000 < now.getTime() : false;
  const tab = (on: boolean) => buttonStyles(on ? "secondary" : "ghost", "sm");
  const file = (live: boolean) => `/api/payroll/sars/file?year=${year}${interim ? "&half=1" : ""}${live ? "&live=1" : ""}`;

  return (
    <PageFrame
      title="Payroll"
      tabs={<SectionTabs section="Payroll" />}
      actions={
        <Link href="/dashboard/payroll/sars/company" className={buttonStyles("secondary")}>
          Your SARS details
        </Link>
      }
    >
      {why && <Notice tone="bad">{why}</Notice>}
      {saved && SAVED[saved] && <Notice tone="good">{SAVED[saved]}</Notice>}
      {months.length === 0 ? (
        <Panel>
          <EmptyState icon={Banknote} title="No paid payroll yet" description="Pay a run and AIBOS works out what you owe SARS for that month." action={{ href: "/dashboard/payroll", label: "Go to pay runs" }} />
        </Panel>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard label="You owe SARS" value={open.reduce((s, m) => s + m.total, 0)} prefix={CURRENCY_PREFIX} icon={Banknote} color={VIZ.blue} hint={`${open.length} ${open.length === 1 ? "month" : "months"} to pay`} />
            <KpiCard label="Late" value={late.reduce((s, m) => s + m.total, 0)} prefix={CURRENCY_PREFIX} icon={AlertTriangle} color={late.length > 0 ? VIZ.red : VIZ.emerald} hint={late.length > 0 ? "SARS charges 10% and interest" : "Nothing is late"} />
            <KpiCard label={next ? `For ${monthName(next.month)}` : "Next payment"} value={next?.total ?? 0} prefix={CURRENCY_PREFIX} icon={CalendarClock} color={VIZ.amber} hint={next ? `Pay before ${formatDate(emp201Due(next.month))}` : "Nothing open"} />
          </div>

          {paying && (
            <Panel className="p-5">
              <h2 className={`text-sm ${strong}`}>Payment to SARS for {monthName(paying.month)}</h2>
              <p className="mt-1 text-sm text-slate-500">Pay in eFiling or at your bank, then record it here.</p>
              <form action={paySars.bind(null, paying.month)} className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
                <div>
                  <Label htmlFor="amount">Amount (R)</Label>
                  <Input id="amount" name="amount" type="number" min="0.01" step="0.01" required defaultValue={paying.total.toFixed(2)} />
                </div>
                <div>
                  <Label htmlFor="paidAt">Paid on</Label>
                  <Input id="paidAt" name="paidAt" type="date" required defaultValue={toDateInputValue(now)} max={toDateInputValue(now)} />
                </div>
                <div>
                  <Label htmlFor="reference">Reference (optional)</Label>
                  <Input id="reference" name="reference" maxLength={60} />
                </div>
                <SubmitButton pendingText="Saving...">Record the payment</SubmitButton>
              </form>
            </Panel>
          )}

          <Panel>
            <div className="px-5 pt-5">
              <h2 className={`text-sm ${strong}`}>EMP201, what to fill in every month</h2>
              <p className="mt-1 text-sm text-slate-500">Copy these figures into eFiling. UIF is the staff&apos;s 1% and yours together{paysSdl ? ", and SDL is 1% of all pay" : ""}.</p>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className={headRow}>
                    <th className={th}>Month</th>
                    <th className={thNum}>People</th>
                    <th className={thNum}>Pay</th>
                    <th className={thNum}>PAYE</th>
                    <th className={thNum}>UIF</th>
                    <th className={thNum}>SDL</th>
                    <th className={thNum}>Total</th>
                    <th className={th}>Status</th>
                    <th className={th}>
                      <span className="sr-only">Payment</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month} className={bodyRow}>
                      <td className={`whitespace-nowrap px-5 py-3 ${strong}`}>
                        {monthName(m.month)}
                        {m.guessed && <span className="block text-xs font-normal text-amber-300 light:text-amber-800">PAYE and UIF estimated</span>}
                      </td>
                      <td className={tdNum}>{m.people}</td>
                      <td className={tdNum}>{formatCurrency(m.gross)}</td>
                      <td className={tdNum}>{formatCurrency(m.paye)}</td>
                      <td className={tdNum}>{formatCurrency(m.uif)}</td>
                      <td className={tdNum}>{formatCurrency(m.sdl)}</td>
                      <td className={`${tdNum} !font-semibold`}>{formatCurrency(m.total)}</td>
                      <td className="whitespace-nowrap px-5 py-3">
                        {m.payment ? (
                          <>
                            <Badge tone="green">Paid</Badge>
                            <span className="block pt-1 text-xs text-slate-500">
                              {formatDate(m.payment.paidAt)}
                              {Math.abs(m.payment.amount - m.total) > 0.99 && `, ${formatCurrency(m.payment.amount)}`}
                            </span>
                          </>
                        ) : m.total === 0 ? (
                          <Badge tone="slate">Nothing to pay</Badge>
                        ) : (
                          <>
                            <Badge tone={late.includes(m) ? "red" : "yellow"}>{late.includes(m) ? "Late" : "To pay"}</Badge>
                            <span className="block pt-1 text-xs text-slate-500">Before {formatDate(emp201Due(m.month))}</span>
                          </>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {m.payment ? (
                          <DeleteButton action={removeSarsPayment.bind(null, m.payment.id)} confirmMessage="Remove this payment? It also leaves Accounting." label="" className="ml-auto" />
                        ) : (
                          m.total > 0 && (
                            <Link href={`/dashboard/payroll/sars?pay=${m.month}`} className={buttonStyles("secondary", "sm", "whitespace-nowrap")}>
                              Record payment
                            </Link>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {months.some((m) => m.guessed) && <p className="px-5 pb-5 text-sm text-slate-500">Older runs only kept one amount for all deductions. Open the run and fill in PAYE and UIF to get exact figures.</p>}
          </Panel>

          {cert && (
            <Panel>
              <div className="flex flex-col gap-3 px-5 pt-5 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h2 className={`text-sm ${strong}`}>IRP5 and IT3(a), once a year</h2>
                  <p className="mt-1 max-w-xl text-sm text-slate-500">
                    {interim ? `March to August ${year - 1}, for SARS only. Don't hand these out to staff.` : `March ${year - 1} to February ${year}. Someone who paid PAYE gets an IRP5, the others an IT3(a).`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {years.map((y) => (
                    <Link key={y} scroll={false} href={`/dashboard/payroll/sars?year=${y}${interim ? "&half=1" : ""}`} className={tab(y === year)}>
                      {y}
                    </Link>
                  ))}
                  <span aria-hidden className="mx-1 h-5 w-px bg-white/10 light:bg-slate-300" />
                  <Link scroll={false} href={`/dashboard/payroll/sars?year=${year}&half=1`} className={tab(interim)}>
                    To August
                  </Link>
                  <Link scroll={false} href={`/dashboard/payroll/sars?year=${year}`} className={tab(!interim)}>
                    Full year
                  </Link>
                </div>
              </div>
              {bossMissing.length > 0 && (
                <p className="mx-5 mt-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300 light:text-amber-800">
                  SARS still needs from your business: {bossMissing.join(", ")}.{" "}
                  <Link href="/dashboard/payroll/sars/company" className="font-semibold underline underline-offset-2">
                    Fill in
                  </Link>
                </p>
              )}
              {rows.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">Nobody was paid in this period.</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className={headRow}>
                        <th className={th}>Employee</th>
                        <th className={th}>Form</th>
                        <th className={thNum}>Pay</th>
                        <th className={thNum}>PAYE</th>
                        <th className={th}>Details</th>
                        <th className={th}>
                          <span className="sr-only">Certificate</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ c, missing }) => (
                        <tr key={c.person.employeeId} className={bodyRow}>
                          <td className={`px-5 py-3 ${strong}`}>{c.person.name}</td>
                          <td className={`${td} whitespace-nowrap`}>{c.kind}</td>
                          <td className={tdNum}>{formatCurrency(c.gross)}</td>
                          <td className={tdNum}>{formatCurrency(c.paye)}</td>
                          <td className={`${td} min-w-52`}>
                            {missing.length === 0 ? <span className="text-emerald-300 light:text-emerald-700">Complete</span> : `Missing: ${missing.join(", ")}`}{" "}
                            <Link href={`/dashboard/hr/${c.person.employeeId}/tax?next=sars`} className={`whitespace-nowrap ${link}`}>
                              {missing.length === 0 ? "Change" : "Fill in"}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            {!interim && missing.length === 0 && bossMissing.length === 0 && (over || cert.gone.has(c.person.employeeId)) && (
                              <a href={`/api/payroll/sars/certificate/${c.person.employeeId}?year=${year}`} target="_blank" rel="noreferrer" className={buttonStyles("ghost", "sm")}>
                                <Download className="h-4 w-4" />
                                PDF
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {rows.length > 0 && (
                <div className="flex flex-col gap-3 border-t border-white/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between light:border-slate-200">
                  <p className="max-w-xl text-sm text-slate-500">
                    {ready
                      ? "Import the test file in SARS's free e@syFile program first. When it finds no mistakes, import the live file and send it."
                      : "When every line says Complete, you can download the file for SARS's e@syFile program here."}
                    {!interim && !over && ` The year ends on ${formatDate(taxYearRange(year!).to)}, so these figures still grow. The staff's PDFs come after that day.`}
                  </p>
                  {ready && (
                    <div className="flex shrink-0 gap-2">
                      <a href={file(false)} className={buttonStyles("secondary")}>
                        Test file
                      </a>
                      <a href={file(true)} className={buttonStyles("primary")}>
                        Live file
                      </a>
                    </div>
                  )}
                </div>
              )}
            </Panel>
          )}
        </>
      )}
    </PageFrame>
  );
}
