"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { balanceBefore, MAX_BANK_BYTES, readBankFile } from "@/lib/bank-file";
import { suggest } from "@/lib/bank-match";
import { openMoney, recordedMoney } from "@/lib/bank-data";
import { booksLocked } from "@/lib/fraud-guard";
import { recordPayment, removePayment } from "@/lib/invoice-payments";
import { recordBillPayment, settleBill } from "@/lib/supplier-bills";
import { parseMoney } from "@/lib/protection";

const PAGE = "/dashboard/accounting/bank";
type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
const cents = (n: number) => Math.round(n * 100) / 100;

/** Back to the page the person was on, keeping the account and filter. */
function back(formData: FormData | null, extra: Record<string, string>): never {
  const params = new URLSearchParams();
  for (const k of ["account", "show"]) {
    const v = formData?.get(k);
    if (typeof v === "string" && v) params.set(k, v);
  }
  for (const [k, v] of Object.entries(extra)) params.set(k, v);
  redirect(`${PAGE}?${params}`);
}
function refresh() {
  revalidatePath("/dashboard/accounting", "layout");
  revalidatePath("/dashboard/invoicing", "layout");
  revalidatePath("/dashboard");
}

export async function createBankAccount(formData: FormData) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) back(null, { why: "Give the account a name, such as FNB Business." });
  if (await db.bankAccount.count({ where: { companyId, name } })) back(null, { why: `You already have an account called ${name}.` });
  const account = await db.bankAccount.create({ data: { companyId, name }, select: { id: true } });
  refresh();
  back(null, { account: account.id });
}

export type ImportState = { message: string } | undefined;

export async function importBankFile(_state: ImportState, formData: FormData): Promise<ImportState> {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = session;
  const account = await db.bankAccount.findFirst({ where: { id: String(formData.get("account") ?? ""), companyId }, select: { id: true, _count: { select: { lines: true } } } });
  if (!account) return { message: "Choose the bank account first." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { message: "Choose the file you downloaded from your bank." };
  if (file.size > MAX_BANK_BYTES) return { message: "This file is larger than 5 MB. Download a shorter period." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Older bank exports use the Windows alphabet.
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  const read = readBankFile(text);
  if (!read.ok) return { message: read.problem };

  const added = await db.$transaction(
    async (tx) => {
      const made = await tx.bankImport.create({ data: { filename: file.name.slice(0, 200), accountId: account.id, userId: session.userId }, select: { id: true } });
      const { count } = await tx.bankLine.createMany({
        data: read.lines.map((l) => ({ accountId: account.id, companyId, importId: made.id, date: new Date(l.date), description: l.description, amount: l.amount, balance: l.balance, hash: l.hash })),
        skipDuplicates: true,
      });
      if (count === 0) await tx.bankImport.delete({ where: { id: made.id } });
      const before = balanceBefore(read.lines);
      if (account._count.lines === 0 && before !== null) await tx.bankAccount.update({ where: { id: account.id }, data: { openingBalance: before } });
      return count;
    },
    { timeout: 60_000 }
  );
  refresh();
  back(formData, { added: String(added), seen: String(read.lines.length - added) });
}

class Refused extends Error {}

/** Links a line to records, or records the payments it stands for. The key
 * comes from a suggestion or the picker; everything in it is checked again. */
async function applyMatch(tx: Tx, o: { companyId: string; userId: string; who: string; lineId: string; key: string }) {
  // One at a time per line.
  await tx.$queryRaw`SELECT 1 FROM "BankLine" WHERE "id" = ${o.lineId} AND "companyId" = ${o.companyId} FOR UPDATE`;
  const line = await tx.bankLine.findFirst({ where: { id: o.lineId, companyId: o.companyId }, select: { id: true, date: true, amount: true, description: true, status: true } });
  if (!line) throw new Refused("This bank line is gone.");
  if (line.status !== "NEW") throw new Refused("This line is already done.");
  const reference = line.description.slice(0, 100);
  const matches: { kind: string; recordId: string; amount: number; created: boolean }[] = [];

  const rec = /^REC:([A-Z_]+):([\w-]+)$/.exec(o.key);
  const pay = /^(INVOICE|BILL):([\w,-]+)$/.exec(o.key);
  if (rec) {
    const found = (await recordedMoney(tx as unknown as typeof db, o.companyId, line.date, line.date)).find((r) => r.kind === rec[1] && r.id === rec[2]);
    if (!found) throw new Refused("That record is already matched, or it's gone.");
    if (cents(found.amount) !== cents(line.amount)) throw new Refused("The amounts don't agree.");
    matches.push({ kind: found.kind, recordId: found.id, amount: line.amount, created: false });
  } else if (pay) {
    if ((pay[1] === "INVOICE") !== line.amount > 0) throw new Refused("Money in goes with an invoice, money out with a bill.");
    const locked = await booksLocked(o.companyId, line.date);
    if (locked) throw new Refused(locked);
    const wanted = pay[2].split(",");
    const open = (await openMoney(tx as unknown as typeof db, o.companyId)).filter((x) => x.kind === pay[1] && wanted.includes(x.id));
    if (open.length !== wanted.length) throw new Refused("One of these is already paid.");
    let left = Math.abs(line.amount);
    if (cents(open.reduce((s, x) => s + x.balance, 0)) < cents(left)) throw new Refused("The bank line is more than what is still owed.");
    for (const x of open) {
      const amount = cents(Math.min(left, x.balance));
      if (amount <= 0) break;
      left = cents(left - amount);
      if (x.kind === "INVOICE") {
        const invoice = await tx.invoice.findFirstOrThrow({ where: { id: x.id, companyId: o.companyId }, select: { id: true, invoiceNumber: true, branchId: true } });
        const { paymentId } = await recordPayment(tx, { companyId: o.companyId, invoice, amount, paidAt: line.date, method: "BANK_TRANSFER", reference, userId: o.userId });
        matches.push({ kind: "INVOICE_PAYMENT", recordId: paymentId, amount, created: true });
      } else {
        const id = await recordBillPayment(tx, { companyId: o.companyId, billId: x.id, amount, paidAt: line.date, method: "BANK_TRANSFER", reference, userId: o.userId });
        matches.push({ kind: "BILL_PAYMENT", recordId: id, amount: -amount, created: true });
      }
    }
  } else throw new Refused("Choose what this line is.");

  await tx.bankMatch.createMany({ data: matches.map((m) => ({ ...m, lineId: line.id })) });
  await tx.bankLine.update({ where: { id: line.id }, data: { status: "MATCHED", matchedAt: new Date(), matchedBy: o.who, note: null } });
}

export async function matchLine(lineId: string, key: string | null, formData: FormData) {
  const s = await requireRole(["OWNER", "ADMIN"]);
  const chosen = key ?? String(formData.get("key") ?? "");
  let problem: string | null = null;
  try {
    await db.$transaction((tx) => applyMatch(tx, { companyId: s.companyId, userId: s.userId, who: s.name, lineId, key: chosen }), { timeout: 20_000 });
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    problem = e.message;
  }
  refresh();
  back(formData, problem ? { why: problem } : {});
}

/** Everything that can only be one thing, in one press. */
export async function matchSureLines(formData: FormData) {
  const s = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = s;
  const accountId = String(formData.get("account") ?? "");
  const lines = await db.bankLine.findMany({ where: { companyId, accountId, status: "NEW" }, orderBy: { date: "asc" }, take: 1000 });
  let done = 0;
  if (lines.length > 0) {
    let [recorded, open] = await Promise.all([recordedMoney(db, companyId, lines[0].date, lines[lines.length - 1].date), openMoney(db, companyId)]);
    for (const line of lines) {
      const [best] = suggest(line, recorded, open);
      if (best?.sure !== "sure") continue;
      try {
        await db.$transaction((tx) => applyMatch(tx, { companyId, userId: s.userId, who: s.name, lineId: line.id, key: best.key }), { timeout: 20_000 });
        done++;
        // What was just used can't fit another line.
        const used = best.key.split(":").pop()!.split(",");
        recorded = recorded.filter((r) => !used.includes(r.id));
        open = open.filter((x) => !used.includes(x.id));
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
      }
    }
  }
  refresh();
  back(formData, { matched: String(done) });
}

/** A cost or income nobody typed in yet: books it from the bank line. */
export async function bookLine(lineId: string, formData: FormData) {
  const s = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = s;
  const category = String(formData.get("category") ?? "").trim().slice(0, 100);
  if (!category) back(formData, { why: "Type what the money was for." });
  const line = await db.bankLine.findFirst({ where: { id: lineId, companyId, status: "NEW" }, select: { date: true, amount: true, description: true } });
  if (!line) back(formData, { why: "This line is already done." });
  const locked = await booksLocked(companyId, line.date);
  if (locked) back(formData, { why: locked });
  await db.$transaction(async (tx) => {
    const claimed = await tx.bankLine.updateMany({ where: { id: lineId, companyId, status: "NEW" }, data: { status: "MATCHED", matchedAt: new Date(), matchedBy: s.name } });
    if (claimed.count !== 1) return;
    const t = await tx.transaction.create({ data: { type: line.amount > 0 ? "INCOME" : "EXPENSE", category, amount: Math.abs(line.amount), date: line.date, description: line.description, companyId }, select: { id: true } });
    await tx.bankMatch.create({ data: { lineId, kind: "TRANSACTION", recordId: t.id, amount: line.amount, created: true } });
  });
  refresh();
  back(formData, {});
}

/** Money between your own accounts, or something that doesn't belong in the books. */
export async function ignoreLine(lineId: string, formData: FormData) {
  const s = await requireRole(["OWNER", "ADMIN"]);
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (!note) back(formData, { why: "Say why this line can be left out." });
  await db.bankLine.updateMany({ where: { id: lineId, companyId: s.companyId, status: "NEW" }, data: { status: "IGNORED", note, matchedAt: new Date(), matchedBy: s.name } });
  refresh();
  back(formData, {});
}

/** Opens a line again. What was made from it goes; what was there before stays. */
export async function undoLine(lineId: string, formData: FormData) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const line = await db.bankLine.findFirst({ where: { id: lineId, companyId }, include: { matches: true } });
  if (!line) back(formData, {});
  if (line.matches.some((m) => m.created)) {
    const locked = await booksLocked(companyId, line.date);
    if (locked) back(formData, { why: locked });
  }
  await db.$transaction(async (tx) => {
    await tx.bankMatch.deleteMany({ where: { lineId } });
    for (const m of line.matches.filter((x) => x.created)) {
      if (m.kind === "INVOICE_PAYMENT") {
        const p = await tx.invoicePayment.findFirst({ where: { id: m.recordId, companyId }, select: { invoiceId: true } });
        if (p) await removePayment(tx, companyId, p.invoiceId, m.recordId);
      } else if (m.kind === "BILL_PAYMENT") {
        const p = await tx.billPayment.findFirst({ where: { id: m.recordId, companyId }, select: { billId: true } });
        await tx.billPayment.deleteMany({ where: { id: m.recordId, companyId } });
        if (p) await settleBill(tx, p.billId);
      } else if (m.kind === "TRANSACTION") await tx.transaction.deleteMany({ where: { id: m.recordId, companyId } });
    }
    await tx.bankLine.update({ where: { id: lineId }, data: { status: "NEW", note: null, matchedAt: null, matchedBy: null } });
  });
  refresh();
  back(formData, {});
}

/** Takes a wrong file back out, as long as none of its lines is used. */
export async function removeImport(importId: string) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const found = await db.bankImport.findFirst({ where: { id: importId, account: { companyId } }, select: { accountId: true, _count: { select: { lines: { where: { status: { not: "NEW" } } } } } } });
  if (!found) redirect(PAGE);
  const params = new URLSearchParams({ account: found.accountId });
  if (found._count.lines > 0) params.set("why", "Some lines of this file are already matched. Undo those first.");
  else {
    await db.$transaction([db.bankLine.deleteMany({ where: { importId, companyId } }), db.bankImport.delete({ where: { id: importId } })]);
    refresh();
  }
  redirect(`${PAGE}?${params}`);
}

export async function setOpeningBalance(accountId: string, formData: FormData) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const raw = String(formData.get("openingBalance") ?? "").trim();
  const value = raw.startsWith("-") ? -(parseMoney(raw.slice(1)) ?? NaN) : parseMoney(raw);
  if (value === null || Number.isNaN(value)) back(formData, { why: "Enter the balance as a number." });
  await db.bankAccount.updateMany({ where: { id: accountId, companyId }, data: { openingBalance: value } });
  refresh();
  back(formData, {});
}
