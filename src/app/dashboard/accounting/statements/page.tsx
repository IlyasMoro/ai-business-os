import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { accountLines, balanceSheet, profitAndLoss, trialBalance, type Balance } from "@/lib/ledger";
import { loadLedger } from "@/lib/ledger-data";
import { quickPeriods, readPeriod, VIEWS } from "@/lib/report-period";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { bodyRow, headRow, link, Notice, PageFrame, Panel, strong, td, tdNum, th, thNum } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Button, buttonStyles } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { ChevronLeft, Download, FileText, SlidersHorizontal } from "@/components/ui/icons";

export const metadata = { title: "Financial reports" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default async function StatementsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const params = await searchParams;
  const p = readPeriod(params);
  const { entries } = await loadLedger(companyId);
  const query = (over: Record<string, string> = {}) => new URLSearchParams({ view: p.view, from: p.fromText, to: p.toText, start: String(p.startMonth), ...over }).toString();
  const to = (over: Record<string, string>) => `/dashboard/accounting/statements?${query(over)}`;
  const pill = (on: boolean) => cn("rounded-full px-3 py-1 text-sm transition-colors", on ? "bg-cyan-400 font-semibold text-[#0a1428]" : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100");
  const oneDay = p.view !== "profit";
  const account = params.account;

  const row = (b: Balance) => (
    <tr key={b.key} className={bodyRow}>
      <td className="px-5 py-2.5 pl-8 text-slate-300 light:text-slate-700">
        {b.key === "earlier" || b.key === "thisYear" ? (
          b.name
        ) : (
          <Link href={to({ account: b.key })} className="hover:text-blue-400">
            {b.name}
          </Link>
        )}
      </td>
      <td className={cn(tdNum, "py-2.5")}>{formatCurrency(b.amount)}</td>
    </tr>
  );
  const group = (name: string, list: Balance[], totalName: string, total: number) => (
    <tbody>
      <tr>
        <th scope="colgroup" colSpan={2} className={`px-5 pb-1 pt-5 text-left ${strong}`}>
          {name}
        </th>
      </tr>
      {list.length === 0 && (
        <tr>
          <td colSpan={2} className="px-5 py-2.5 pl-8 text-slate-500">
            Nothing in this period
          </td>
        </tr>
      )}
      {list.map(row)}
      {sum(totalName, total)}
    </tbody>
  );
  const sum = (name: string, amount: number, big = false) => (
    <tr className="border-t border-white/[0.12] light:border-slate-300">
      <td className={`px-5 py-3 ${strong} ${big ? "text-base" : ""}`}>{name}</td>
      <td className={cn(tdNum, strong, big && "text-base", big && (amount < 0 ? "text-red-400 light:text-red-700" : "text-emerald-400 light:text-emerald-700"))}>{formatCurrency(amount)}</td>
    </tr>
  );

  let body: React.ReactNode;
  if (account) {
    const a = accountLines(entries, account, p.view === "profit" ? p.from : p.yearStart, p.end);
    const shown = a.lines.slice(-500).reverse();
    body = (
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <h2 className={strong}>{a.account?.name ?? "This account"}</h2>
          <Link href={to({})} className={`inline-flex items-center gap-1 text-sm ${link}`}>
            <ChevronLeft className="h-4 w-4" />
            Back to the report
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className={headRow}>
                <th className={th}>Date</th>
                <th className={th}>What</th>
                <th className={thNum}>Debit</th>
                <th className={thNum}>Credit</th>
                <th className={thNum}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l, i) => (
                <tr key={i} className={bodyRow}>
                  <td className={`${td} whitespace-nowrap`}>{formatDate(l.date)}</td>
                  <td className="px-5 py-3 text-slate-300 light:text-slate-700">
                    {l.href ? (
                      <Link href={l.href} className="hover:text-blue-400">
                        {l.text}
                      </Link>
                    ) : (
                      l.text
                    )}
                  </td>
                  <td className={tdNum}>{l.amount > 0 && formatCurrency(l.amount)}</td>
                  <td className={tdNum}>{l.amount < 0 && formatCurrency(-l.amount)}</td>
                  <td className={tdNum}>{formatCurrency(l.balance)}</td>
                </tr>
              ))}
              <tr className={bodyRow}>
                <td />
                <td className={td}>{a.lines.length > shown.length ? "Older lines are in the CSV" : "Balance before"}</td>
                <td />
                <td />
                <td className={tdNum}>{a.lines.length > shown.length ? "" : formatCurrency(a.before)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
    );
  } else if (entries.length === 0) {
    body = (
      <Panel>
        <EmptyState icon={FileText} title="Nothing to report yet" description="Your invoices, bills, payroll and stock make these reports by themselves. They fill in as you work." />
      </Panel>
    );
  } else if (p.view === "profit") {
    const r = profitAndLoss(entries, p.from, p.end);
    body = (
      <Panel>
        <table className="w-full text-sm">
          {group("Income", r.income, "Total income", r.totals.income)}
          {group("Cost of what was sold", r.cogs, "Total cost of sales", r.totals.cogs)}
          <tbody>{sum("Gross profit", r.totals.gross)}</tbody>
          {group("Running costs", r.expenses, "Total running costs", r.totals.expenses)}
          <tbody>{sum(r.totals.profit < 0 ? "Loss" : "Profit", r.totals.profit, true)}</tbody>
        </table>
      </Panel>
    );
  } else if (p.view === "balance") {
    const r = balanceSheet(entries, p.end, p.yearStart);
    body = (
      <>
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <Panel>
            <table className="w-full text-sm">{group("What the company has", r.assets, "Total assets", r.totals.assets)}</table>
          </Panel>
          <Panel>
            <table className="w-full text-sm">
              {group("What the company owes", r.liabilities, "Total liabilities", r.totals.liabilities)}
              {group("What belongs to the owner", r.equity, "Total equity", r.totals.equity)}
              <tbody>{sum("Liabilities and equity together", r.totals.liabilities + r.totals.equity)}</tbody>
            </table>
          </Panel>
        </div>
        {(r.assets.find((a) => a.key === "bank")?.amount ?? 0) < 0 && (
          <Notice tone="warn">
            Bank and cash is below zero. Usually the money the company started with is missing: fill in the{" "}
            <Link href="/dashboard/accounting/statements/setup" className={link}>
              opening balances
            </Link>
            .
          </Notice>
        )}
      </>
    );
  } else {
    const t = trialBalance(entries, p.end, p.yearStart);
    body = (
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className={headRow}>
                <th className={th}>Code</th>
                <th className={th}>Account</th>
                <th className={thNum}>Debit</th>
                <th className={thNum}>Credit</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.key} className={bodyRow}>
                  <td className={`${td} tabular-nums`}>{r.code}</td>
                  <td className="px-5 py-3 text-slate-300 light:text-slate-700">
                    {r.key === "earlier" ? (
                      r.name
                    ) : (
                      <Link href={to({ account: r.key })} className="hover:text-blue-400">
                        {r.name}
                      </Link>
                    )}
                  </td>
                  <td className={tdNum}>{r.amount > 0 && formatCurrency(r.amount)}</td>
                  <td className={tdNum}>{r.amount < 0 && formatCurrency(-r.amount)}</td>
                </tr>
              ))}
              <tr className="border-t border-white/[0.12] light:border-slate-300">
                <td />
                <td className={`px-5 py-3 ${strong}`}>Together</td>
                <td className={`${tdNum} ${strong}`}>{formatCurrency(t.debit)}</td>
                <td className={`${tdNum} ${strong}`}>{formatCurrency(t.credit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
    );
  }

  return (
    <PageFrame title="Accounting" tabs={<SectionTabs section="Accounting" />}>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Reports" className="flex flex-wrap gap-1">
          {VIEWS.map((v) => (
            <Link key={v.key} href={to({ view: v.key })} aria-current={v.key === p.view ? "page" : undefined} className={pill(v.key === p.view)}>
              {v.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/accounting/statements/setup" className={buttonStyles("ghost")}>
            <SlidersHorizontal className="h-4 w-4" />
            Set up
          </Link>
          <a href={`/api/reports/books?${query({ format: "csv" })}`} className={buttonStyles("secondary")}>
            <Download className="h-4 w-4" />
            All entries, CSV
          </a>
          <a href={`/api/reports/books?${query()}`} target="_blank" rel="noreferrer" className={buttonStyles("primary")}>
            <FileText className="h-4 w-4" />
            PDF
          </a>
        </div>
      </div>
      <form key={query()} method="GET" className="mt-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value={p.view} />
        {!oneDay && (
          <div className="w-40">
            <Label htmlFor="from">From</Label>
            <Input id="from" name="from" type="date" defaultValue={p.fromText} />
          </div>
        )}
        <div className="w-40">
          <Label htmlFor="to">{oneDay ? "On" : "To"}</Label>
          <Input id="to" name="to" type="date" defaultValue={p.toText} />
        </div>
        <div className="w-44">
          <Label htmlFor="start">Financial year starts</Label>
          <Select id="start" name="start" defaultValue={p.startMonth}>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="secondary">
          Show
        </Button>
        {!oneDay && (
          <span className="flex flex-wrap gap-1 pb-1">
            {quickPeriods(p.startMonth).map((q) => (
              <Link key={q.label} href={to({ from: q.from, to: q.to })} className={pill(q.from === p.fromText && q.to === p.toText)}>
                {q.label}
              </Link>
            ))}
          </span>
        )}
      </form>
      {body}
      <p className="mt-3 text-sm text-slate-500">Press any line to see what is behind it. Sales and bills count on their date, paid or not, and VAT is left out of income and costs. Let your accountant check these before you file anything.</p>
    </PageFrame>
  );
}
