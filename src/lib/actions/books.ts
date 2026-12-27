"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { ACCOUNTS, CATEGORY_CHOICES, type AccountKey } from "@/lib/ledger";
import { booksLocked } from "@/lib/fraud-guard";
import { parseMoney } from "@/lib/protection";

const PAGE = "/dashboard/accounting/statements/setup";

/** Which account each category belongs to. */
export async function saveCategoryAccounts(formData: FormData) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const rows: { type: "INCOME" | "EXPENSE"; category: string; account: string; companyId: string }[] = [];
  for (const [name, value] of formData.entries()) {
    const m = /^cat:(INCOME|EXPENSE):(.{1,100})$/.exec(name);
    if (!m || typeof value !== "string") continue;
    if (value !== "normal" && !CATEGORY_CHOICES.includes(value as AccountKey)) continue;
    rows.push({ type: m[1] as "INCOME" | "EXPENSE", category: m[2].trim(), account: value, companyId });
  }
  await db.$transaction(rows.map((r) => db.categoryAccount.upsert({ where: { companyId_type_category: { companyId, type: r.type, category: r.category } }, create: r, update: { account: r.account } })));
  revalidatePath("/dashboard/accounting", "layout");
  redirect(`${PAGE}?saved=1`);
}

/** What the company had and owed before AIBOS. Typed as plain amounts; the
 * side (have or owe) comes from the account. */
export async function saveOpeningBalances(formData: FormData) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const stop = (m: string): never => redirect(`${PAGE}?why=${encodeURIComponent(m)}`);
  const raw = String(formData.get("date") ?? "");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw) : null;
  if (!date || Number.isNaN(date.getTime())) return stop("Enter the day these balances are for.");
  const old = await db.openingBalances.findUnique({ where: { companyId }, select: { date: true } });
  const locked = await booksLocked(companyId, date, old?.date);
  if (locked) return stop(locked);
  const amounts: Partial<Record<AccountKey, number>> = {};
  for (const key of Object.keys(ACCOUNTS) as AccountKey[]) {
    const text = String(formData.get(key) ?? "").trim();
    if (!text) continue;
    const minus = text.startsWith("-");
    const n = parseMoney(minus ? text.slice(1) : text);
    if (n === null) return stop(`${ACCOUNTS[key].name}: enter an amount.`);
    if (n !== 0) amounts[key] = (ACCOUNTS[key].group === "asset" ? 1 : -1) * (minus ? -n : n);
  }
  await db.openingBalances.upsert({ where: { companyId }, create: { companyId, date, amounts }, update: { date, amounts } });
  revalidatePath("/dashboard/accounting", "layout");
  redirect(`${PAGE}?saved=1`);
}
