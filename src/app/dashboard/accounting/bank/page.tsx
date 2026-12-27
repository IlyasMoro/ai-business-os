import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { matchLabels, openMoney, recordedMoney } from "@/lib/bank-data";
import { learnedCategory, suggest } from "@/lib/bank-match";
import { createBankAccount, matchLine, matchSureLines, removeImport, setOpeningBalance, undoLine } from "@/lib/actions/bank";
import { cn, CURRENCY_PREFIX, formatCurrency, formatDate } from "@/lib/utils";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { VIZ } from "@/components/dash-viz/colors";
import { BankImportForm, BankLineChoices } from "@/components/finance/bank-forms";
import { link, Notice, PageFrame, Panel, strong } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Input, Label } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { Pagination } from "@/components/ui/pagination";
import { CheckCircle2, ClipboardList, Wallet } from "@/components/ui/icons";

export const metadata = { title: "Bank" };

const PER_PAGE = 30;
const COMMON = ["Bank charges", "Fuel", "Rent", "Electricity", "Transport", "Interest", "Owner contribution", "Owner drawings", "Loan repayment", "Equipment"];

export default async function BankPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const params = await searchParams;
  const accounts = await db.bankAccount.findMany({ where: { companyId }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, openingBalance: true } });
  const account = accounts.find((a) => a.id === params.account) ?? accounts[0];

  if (!account) {
    return (
      <PageFrame title="Accounting" tabs={<SectionTabs section="Accounting" />}>
        {params.why && <Notice tone="bad">{params.why}</Notice>}
        <Panel className="mx-auto max-w-xl p-6">
          <h2 className={`text-lg ${strong}`}>Compare your books with your bank</h2>
          <p className="mt-2 text-sm text-slate-400 light:text-slate-500">
            Download a statement from your bank as CSV or OFX and load it here. AIBOS finds which invoice, bill or cost each line belongs to, and shows you what doesn&apos;t fit. AIBOS never signs in to your bank.
          </p>
          <form action={createBankAccount} className="mt-5 flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-56">
              <Label htmlFor="name">Name of the account</Label>
              <Input id="name" name="name" required maxLength={80} placeholder="FNB Business" />
            </div>
            <SubmitButton pendingText="Adding...">Add account</SubmitButton>
          </form>
        </Panel>
      </PageFrame>
    );
  }

  const show = params.show === "done" ? "done" : "todo";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const [todo, doneCount, sums, imports] = await Promise.all([
    db.bankLine.findMany({ where: { companyId, accountId: account.id, status: "NEW" }, orderBy: [{ date: "desc" }, { id: "asc" }], take: 1000 }),
    db.bankLine.count({ where: { companyId, accountId: account.id, status: { not: "NEW" } } }),
    db.bankLine.aggregate({ where: { companyId, accountId: account.id }, _sum: { amount: true }, _max: { date: true }, _min: { date: true } }),
    db.bankImport.findMany({ where: { accountId: account.id }, orderBy: { createdAt: "desc" }, take: 5, include: { _count: { select: { lines: true } } } }),
  ]);
  const balance = Math.round((account.openingBalance + (sums._sum.amount ?? 0)) * 100) / 100;
  const total = todo.length + doneCount;

  const [recorded, open, past] =
    todo.length > 0
      ? await Promise.all([
          recordedMoney(db, companyId, todo[todo.length - 1].date, todo[0].date),
          openMoney(db, companyId),
          db.bankLine.findMany({ where: { companyId, status: "MATCHED", matches: { some: { kind: "TRANSACTION" } } }, orderBy: { matchedAt: "desc" }, take: 500, select: { description: true, amount: true, matches: { select: { recordId: true } } } }),
        ])
      : [[], [], []];
  const suggestions = new Map(todo.map((l) => [l.id, suggest(l, recorded, open)]));
  const sure = [...suggestions.values()].filter((s) => s[0]?.sure === "sure").length;

  const booked = await db.transaction.findMany({ where: { companyId }, distinct: ["category"], select: { category: true }, take: 100 });
  const pastCategories = new Map((await db.transaction.findMany({ where: { companyId, id: { in: past.flatMap((p) => p.matches.map((m) => m.recordId)) } }, select: { id: true, category: true } })).map((t) => [t.id, t.category]));
  const learned = past.flatMap((p) => p.matches.flatMap((m) => (pastCategories.has(m.recordId) ? [{ description: p.description, amount: p.amount, category: pastCategories.get(m.recordId)! }] : [])));
  const categories = [...new Set([...COMMON, ...booked.map((b) => b.category)])].sort();

  const done = show === "done" ? await db.bankLine.findMany({ where: { companyId, accountId: account.id, status: { not: "NEW" } }, include: { matches: true }, orderBy: [{ date: "desc" }, { id: "asc" }], skip: (page - 1) * PER_PAGE, take: PER_PAGE }) : [];
  const labels = await matchLabels(companyId, done.flatMap((d) => d.matches));
  const shown = todo.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const keep = <input type="hidden" name="account" value={account.id} />;
  const href = (o: Record<string, string>) => `/dashboard/accounting/bank?${new URLSearchParams({ account: account.id, ...o })}`;
  const pill = (on: boolean) => cn("rounded-full px-3 py-1 text-sm transition-colors", on ? "bg-cyan-400 font-semibold text-[#0a1428]" : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100");
  const amountText = (n: number) => <span className={cn("whitespace-nowrap text-right font-semibold tabular-nums", n > 0 ? "text-emerald-400 light:text-emerald-700" : "text-slate-100 light:text-slate-900")}>{n > 0 ? `+${formatCurrency(n)}` : formatCurrency(n)}</span>;

  return (
    <PageFrame title="Accounting" tabs={<SectionTabs section="Accounting" />}>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <nav aria-label="Bank accounts" className="flex flex-wrap items-center gap-1">
          {accounts.map((a) => (
            <Link key={a.id} href={`/dashboard/accounting/bank?account=${a.id}`} aria-current={a.id === account.id ? "page" : undefined} className={pill(a.id === account.id)}>
              {a.name}
            </Link>
          ))}
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-full px-3 py-1 text-sm text-cyan-300 hover:text-cyan-200 light:text-cyan-800">Add account</summary>
            <form action={createBankAccount} className="mt-2 flex items-center gap-2">
              <Input name="name" required maxLength={80} aria-label="Name of the account" placeholder="Capitec savings" />
              <SubmitButton variant="secondary" pendingText="Adding...">
                Add
              </SubmitButton>
            </form>
          </details>
        </nav>
        <BankImportForm key={account.id} accountId={account.id} />
      </div>

      {params.why && <Notice tone="bad">{params.why}</Notice>}
      {params.added && (
        <Notice tone="good">
          {params.added === "0" ? "Every line of this file was already here." : `${params.added} new ${params.added === "1" ? "line" : "lines"} added.`}
          {params.added !== "0" && Number(params.seen) > 0 && ` ${params.seen} ${params.seen === "1" ? "was" : "were"} already here.`}
        </Notice>
      )}
      {params.matched && <Notice tone={params.matched === "0" ? "info" : "good"}>{params.matched === "0" ? "Nothing could be matched for certain." : `${params.matched} ${params.matched === "1" ? "line" : "lines"} matched.`}</Notice>}

      {total === 0 ? (
        <Panel>
          <EmptyState icon={Wallet} title="Load your first statement" description="In your bank's website or app, open the account, choose Download or Export, and pick CSV or OFX. Then press Import statement." />
        </Panel>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard label="Balance at the bank" value={balance} prefix={CURRENCY_PREFIX} icon={Wallet} color={VIZ.blue} hint={sums._max.date ? `On ${formatDate(sums._max.date)}` : undefined} />
            <KpiCard label="Lines to explain" value={todo.length} icon={ClipboardList} color={todo.length > 0 ? VIZ.amber : VIZ.emerald} hint={todo.length > 0 ? `${formatCurrency(todo.reduce((s, l) => s + Math.abs(l.amount), 0), { cents: false })} moved` : "Your books agree with your bank"} />
            <KpiCard label="Done" value={doneCount} icon={CheckCircle2} color={VIZ.emerald} progress={{ pct: total ? (doneCount / total) * 100 : 0, label: `${Math.round((doneCount / total) * 100)}% of all lines` }} />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1">
              <Link href={href({})} className={pill(show === "todo")}>
                To explain ({todo.length})
              </Link>
              <Link href={href({ show: "done" })} className={pill(show === "done")}>
                Done ({doneCount})
              </Link>
            </div>
            {show === "todo" && sure > 0 && (
              <form action={matchSureLines}>
                {keep}
                <SubmitButton pendingText="Matching...">
                  Match the {sure} sure {sure === 1 ? "one" : "ones"}
                </SubmitButton>
              </form>
            )}
          </div>

          <Panel className="mt-3">
            {show === "todo" && shown.length === 0 && <EmptyState icon={CheckCircle2} title="Everything is explained" description="Every line on your statement belongs to something in AIBOS." />}
            {show === "done" && done.length === 0 && <EmptyState icon={ClipboardList} title="Nothing done yet" description="Lines you match appear here." />}
            <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
              {show === "todo" &&
                shown.map((l) => {
                  const [first, ...rest] = suggestions.get(l.id) ?? [];
                  const guess = learnedCategory(l.description, l.amount, learned);
                  const choices = open
                    .filter((o) => (l.amount > 0 ? o.kind === "INVOICE" : o.kind === "BILL") && o.balance >= Math.abs(l.amount) - 0.005)
                    .map((o) => ({ key: `${o.kind}:${o.id}`, label: `${o.number}, ${o.who}, ${formatCurrency(o.balance)}` }));
                  return (
                    <li key={l.id} className="px-5 py-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="break-words font-medium text-slate-50 light:text-slate-900">{l.description}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{formatDate(l.date)}</p>
                        </div>
                        {amountText(l.amount)}
                      </div>
                      {first && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {[first, ...rest].map((s, i) => (
                            <form key={s.key} action={matchLine.bind(null, l.id, s.key)}>
                              {keep}
                              <SubmitButton variant={i === 0 && s.sure !== "maybe" ? "primary" : "secondary"} pendingText="Matching...">
                                {s.label}
                                {s.sure === "maybe" ? "?" : ""}
                              </SubmitButton>
                            </form>
                          ))}
                        </div>
                      )}
                      <details className="mt-2" open={!first}>
                        <summary className={`cursor-pointer text-sm ${link}`}>{first ? "Something else" : "What is this?"}</summary>
                        <BankLineChoices lineId={l.id} accountId={account.id} moneyIn={l.amount > 0} categories={categories} learned={guess} open={choices} />
                      </details>
                    </li>
                  );
                })}
              {show === "done" &&
                done.map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-slate-50 light:text-slate-900">{l.description}</p>
                      <p className="mt-0.5 text-sm text-slate-400 light:text-slate-500">
                        {l.status === "IGNORED"
                          ? `Left out: ${l.note}`
                          : l.matches.map((m, i) => {
                              const to = labels.get(`${m.kind}:${m.recordId}`);
                              return (
                                <span key={m.id}>
                                  {i > 0 && ", "}
                                  {to ? (
                                    <Link href={to.href} className={link}>
                                      {to.label}
                                    </Link>
                                  ) : (
                                    "a record that was deleted"
                                  )}
                                </span>
                              );
                            })}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDate(l.date)}
                        {l.matchedBy && `, by ${l.matchedBy}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {amountText(l.amount)}
                      <form action={undoLine.bind(null, l.id)}>
                        {keep}
                        <input type="hidden" name="show" value="done" />
                        <SubmitButton variant="ghost" pendingText="Undoing...">
                          Undo
                        </SubmitButton>
                      </form>
                    </div>
                  </li>
                ))}
            </ul>
            <Pagination page={page} totalPages={Math.ceil((show === "todo" ? todo.length : doneCount) / PER_PAGE)} basePath="/dashboard/accounting/bank" query={{ account: account.id, ...(show === "done" && { show }) }} />
          </Panel>

          <details className="mt-6">
            <summary className="cursor-pointer text-sm text-slate-400 hover:text-slate-200 light:text-slate-500 light:hover:text-slate-800">Files and opening balance</summary>
            <Panel className="mt-3 p-5">
              <ul className="divide-y divide-white/[0.06] text-sm light:divide-slate-200">
                {imports.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-words text-slate-300 light:text-slate-700">
                      {i.filename}
                      <span className="text-slate-500">
                        , {i._count.lines} lines, {formatDate(i.createdAt)}
                      </span>
                    </span>
                    <DeleteButton action={removeImport.bind(null, i.id)} confirmMessage="Take the lines of this file out again?" label="Remove" />
                  </li>
                ))}
              </ul>
              <form action={setOpeningBalance.bind(null, account.id)} className="mt-4 flex flex-wrap items-end gap-3">
                {keep}
                <div>
                  <Label htmlFor="openingBalance">Balance before {sums._min.date ? formatDate(sums._min.date) : "the first line"}</Label>
                  <Input id="openingBalance" name="openingBalance" inputMode="decimal" defaultValue={account.openingBalance.toFixed(2)} />
                </div>
                <SubmitButton variant="secondary" pendingText="Saving...">
                  Save
                </SubmitButton>
              </form>
            </Panel>
          </details>
        </>
      )}
    </PageFrame>
  );
}
