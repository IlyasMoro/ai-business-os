import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { formatDate, toDateInputValue } from "@/lib/utils";
import { saveProtection } from "@/lib/actions/security";
import { SecurityHead } from "@/components/security/security-head";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui-dark/card";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { SettingToggle } from "@/components/ui-dark/setting-toggle";
import { SubmitButton } from "@/components/ui-dark/submit-button";

export const metadata = { title: "Protection" };

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const clock = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Rules that stop fraud before it happens. All off until chosen. */
export default async function ProtectionPage({ searchParams }: { searchParams: Promise<{ why?: string; saved?: string }> }) {
  const session = await requireRole(["OWNER"]);
  const { why, saved } = await searchParams;
  const [s, managers, people] = await Promise.all([
    db.fraudSettings.findUnique({ where: { companyId: session.companyId } }),
    db.user.findMany({ where: { companyId: session.companyId, role: { in: ["OWNER", "ADMIN"] } }, select: { id: true, name: true, twoFactorEnabledAt: true }, orderBy: { name: "asc" } }),
    db.user.count({ where: { companyId: session.companyId } }),
  ]);
  const open = managers.filter((m) => !m.twoFactorEnabledAt);
  const hint = "mt-1 text-sm text-slate-400 light:text-slate-500";

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <SecurityHead view="protection">Rules that stop fraud before it happens. Changing them is written in the audit log too.</SecurityHead>

        <div className="mt-5 space-y-2">
          {why && <p className="rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 light:text-red-700">{why}</p>}
          {saved && <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 light:text-emerald-700">Saved.</p>}
        </div>

        <form action={saveProtection} className="mt-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Close the books</CardTitle>
            </CardHeader>
            <CardContent>
              <Label htmlFor="booksLockedUntil">Closed up to and including</Label>
              <div className="mt-1 sm:w-56">
                <Input id="booksLockedUntil" name="booksLockedUntil" type="date" defaultValue={s?.booksLockedUntil ? toDateInputValue(s.booksLockedUntil) : ""} />
              </div>
              <p className={hint}>
                Money up to that day can&apos;t be added, changed or deleted by anyone. Do this once your accountant is done with a month. Leave it empty to keep everything open.
                {s?.booksLockedUntil && ` Closed now up to ${formatDate(s.booksLockedUntil)}.`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Two people for big money</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <SettingToggle
                name="twoPersonPayroll"
                label="Payroll"
                description={managers.length < 2 ? "Whoever puts people on a pay run can't also mark it paid. Needs a second owner or admin; you have one." : "Whoever puts people on a pay run can't also mark it paid."}
                defaultChecked={s?.twoPersonPayroll ?? false}
              />
              <div>
                <SettingToggle
                  name="twoPersonBuying"
                  label="Buying"
                  description={people < 2 ? "Whoever makes a big purchase order can't also receive it. Needs a second team member; you are alone." : "Whoever makes a big purchase order can't also receive it."}
                  defaultChecked={s?.twoPersonPurchases != null}
                />
                <Label htmlFor="twoPersonPurchases" className="mt-4 block">
                  From this amount (R)
                </Label>
                <Input id="twoPersonPurchases" name="twoPersonPurchases" inputMode="decimal" autoComplete="off" defaultValue={s?.twoPersonPurchases ?? 10000} className="mt-1 sm:w-56" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Two step sign in</CardTitle>
            </CardHeader>
            <CardContent>
              <SettingToggle
                name="requireTwoStep"
                label="Owners and admins must use it"
                description="A code from their phone after the password. They get a week to switch it on; after that AIBOS stays closed for them until they do."
                defaultChecked={s?.requireTwoStep ?? true}
              />
              <p className="mt-4 text-sm text-slate-300 light:text-slate-700">
                {open.length === 0
                  ? "Everyone who can see money uses two steps to sign in."
                  : `${open.map((m) => m.name).join(", ")} still ${open.length === 1 ? "signs" : "sign"} in with a password only. A stolen password is the easiest way in.`}
              </p>
              {open.length > 0 && <p className={hint}>Each person switches it on under My account.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Working hours</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end gap-3">
                {(
                  [
                    ["dayStart", "Start", s?.dayStart ?? 5],
                    ["dayEnd", "End", s?.dayEnd ?? 22],
                  ] as const
                ).map(([name, label, value]) => (
                  <div key={name}>
                    <Label htmlFor={name}>{label}</Label>
                    <Select id={name} name={name} defaultValue={value} className="mt-1 w-32">
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {clock(h)}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
              <p className={hint}>Fraud watch points out money changes outside these hours. Nothing is blocked.</p>
            </CardContent>
          </Card>

          <SubmitButton pendingText="Saving...">Save rules</SubmitButton>
        </form>
      </div>
    </div>
  );
}
