import { requireRole } from "@/lib/dal";
import { saveCategoryAccounts, saveOpeningBalances } from "@/lib/actions/books";
import { ACCOUNTS, CATEGORY_CHOICES, guessAccount, type AccountKey } from "@/lib/ledger";
import { loadLedger } from "@/lib/ledger-data";
import { toDateInputValue } from "@/lib/utils";
import { Notice, PageFrame } from "@/components/finance/frame";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui-dark/card";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";

export const metadata = { title: "Set up the reports" };

const OPENING: { key: AccountKey; label: string }[] = [
  { key: "bank", label: "Money in the bank and cash" },
  { key: "debtors", label: "Customers owed you" },
  { key: "equipment", label: "Equipment and vehicles, what they are worth" },
  { key: "otherAssets", label: "Other things of value, such as a deposit" },
  { key: "creditors", label: "You owed suppliers" },
  { key: "vat", label: "You owed SARS for VAT" },
  { key: "payrollTax", label: "You owed SARS for PAYE and UIF" },
  { key: "loans", label: "Loans still to pay back" },
];

export default async function ReportSetupPage({ searchParams }: { searchParams: Promise<{ saved?: string; why?: string; from?: string }> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const { saved, why, from } = await searchParams;
  const { categories, opening, used } = await loadLedger(companyId);
  const chosen = new Map(categories.map((c) => [`${c.type}|${c.category.toLowerCase()}`, c.account]));
  const list = used.filter((u) => u.category !== "Refunds").sort((a, b) => a.category.localeCompare(b.category));
  const value = (k: AccountKey) => {
    const n = opening?.amounts[k];
    return n ? String(ACCOUNTS[k].group === "asset" ? n : -n) : "";
  };

  return (
    <PageFrame narrow back={from === "start" ? { href: "/dashboard/start", label: "Back to your first steps" } : { href: "/dashboard/accounting/statements", label: "Back to the reports" }} title="Set up the reports" lead="Two things AIBOS can't know by itself. Fill them in once.">
      {saved && <Notice tone="good">Saved.</Notice>}
      {why && <Notice tone="bad">{why}</Notice>}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>What the company had when it started with AIBOS</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={saveOpeningBalances} className="space-y-4">
            <div className="sm:w-56">
              <Label htmlFor="date">On this day</Label>
              <Input id="date" name="date" type="date" required defaultValue={opening ? toDateInputValue(opening.date) : ""} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {OPENING.map((o) => (
                <div key={o.key}>
                  <Label htmlFor={o.key}>{o.label}</Label>
                  <Input id={o.key} name={o.key} inputMode="decimal" placeholder="0.00" defaultValue={value(o.key)} />
                </div>
              ))}
            </div>
            <p className="text-sm text-slate-500">Leave out invoices and bills that are in AIBOS already, or they count twice. Stock needs nothing here: your opening stock is counted by itself.</p>
            <SubmitButton pendingText="Saving...">Save balances</SubmitButton>
          </form>
        </CardContent>
      </Card>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>What your categories mean</CardTitle>
        </CardHeader>
        <CardContent>
          {list.length === 0 ? (
            <p className="text-sm text-slate-500">Your own categories from Accounting appear here once you use them.</p>
          ) : (
            <form action={saveCategoryAccounts} className="space-y-4">
              <p className="text-sm text-slate-400 light:text-slate-500">Most are normal income or costs. A loan, money from the owner or a vehicle is not: those belong on the balance sheet.</p>
              <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
                {list.map((u) => {
                  const id = `cat:${u.type}:${u.category}`;
                  return (
                    <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <label htmlFor={id} className="text-sm text-slate-200 light:text-slate-800">
                        {u.category}
                      </label>
                      <Select id={id} name={id} defaultValue={chosen.get(`${u.type}|${u.category.toLowerCase()}`) ?? guessAccount(u.type, u.category) ?? "normal"} className="w-64">
                        <option value="normal">{u.type === "INCOME" ? "Normal income" : "Normal cost"}</option>
                        {CATEGORY_CHOICES.map((c) => (
                          <option key={c} value={c}>
                            {ACCOUNTS[c].name}
                          </option>
                        ))}
                      </Select>
                    </li>
                  );
                })}
              </ul>
              <SubmitButton pendingText="Saving...">Save categories</SubmitButton>
            </form>
          )}
        </CardContent>
      </Card>
    </PageFrame>
  );
}
