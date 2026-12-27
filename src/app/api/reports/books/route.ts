import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
import { balanceSheet, profitAndLoss, trialBalance, type Balance } from "@/lib/ledger";
import { loadLedger } from "@/lib/ledger-data";
import { pdfSheet } from "@/lib/pdf-sheet";
import { readPeriod, VIEWS } from "@/lib/report-period";
import { formatCurrencyPlain, formatDate } from "@/lib/utils";

/** The accountant's reports as a PDF, or every entry behind them as CSV. */
export async function GET(request: Request) {
  const session = await requireModuleApi("accounting");
  if (session instanceof Response) return session;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const p = readPeriod(params);
  const { entries } = await loadLedger(session.companyId);
  const title = VIEWS.find((v) => v.key === p.view)!.label;
  const who = { id: session.userId, companyId: session.companyId, name: session.name };
  const file = (body: BodyInit, type: string, name: string) => new NextResponse(body, { headers: { "Content-Type": type, "Content-Disposition": `${type.startsWith("text") ? "attachment" : "inline"}; filename="${name}"`, "Cache-Control": "private, no-store" } });

  if (params.format === "csv") {
    await logEvent("EXPORT", who, "General ledger");
    const rows = entries.filter((e) => e.date >= p.from && e.date < p.end).flatMap((e, i) => e.lines.map((l) => [i + 1, e.date.toISOString().slice(0, 10), e.text, l.account.code, l.account.name, l.amount > 0 ? l.amount : null, l.amount < 0 ? -l.amount : null]));
    return file(toCsv(["Entry", "Date", "Text", "Account", "Account name", "Debit", "Credit"], rows), "text/csv; charset=utf-8", `general_ledger_${p.fromText}_${p.toText}.csv`);
  }
  await logEvent("EXPORT", who, title);

  const company = await db.company.findUniqueOrThrow({ where: { id: session.companyId }, select: { name: true, logoData: true, logoMimeType: true } });
  const money = formatCurrencyPlain;
  const pdf = await pdfSheet({ ...company, logoData: company.logoData ? new Uint8Array(company.logoData) : null }, title, p.view === "profit" ? `${formatDate(p.from)} to ${formatDate(p.to)}` : `On ${formatDate(p.to)}`);
  const group = (name: string, list: Balance[], total: string, sum: number) => {
    pdf.row([name, ""], { bold: true });
    for (const b of list) pdf.row([b.name, money(b.amount)], { indent: 10 });
    pdf.row([total, money(sum)], { bold: true, line: true });
    pdf.gap(8);
  };
  if (p.view === "trial") {
    const t = trialBalance(entries, p.end, p.yearStart);
    pdf.table([{ title: "Account", width: 275 }, { title: "Code", width: 60 }, { title: "Debit", width: 80, right: true }, { title: "Credit", width: 80, right: true }]);
    for (const r of t.rows) pdf.row([r.name, r.code, r.amount > 0 ? money(r.amount) : "", r.amount < 0 ? money(-r.amount) : ""]);
    pdf.row(["Together", "", money(t.debit), money(t.credit)], { bold: true, line: true });
  } else {
    pdf.table([{ title: "", width: 375 }, { title: "Rand", width: 120, right: true }]);
    if (p.view === "profit") {
      const r = profitAndLoss(entries, p.from, p.end);
      group("Income", r.income, "Total income", r.totals.income);
      group("Cost of what was sold", r.cogs, "Total cost of sales", r.totals.cogs);
      pdf.row(["Gross profit", money(r.totals.gross)], { bold: true });
      pdf.gap(8);
      group("Running costs", r.expenses, "Total running costs", r.totals.expenses);
      pdf.row([r.totals.profit < 0 ? "Loss" : "Profit", money(r.totals.profit)], { bold: true, line: true });
    } else {
      const r = balanceSheet(entries, p.end, p.yearStart);
      group("What the company has", r.assets, "Total assets", r.totals.assets);
      group("What the company owes", r.liabilities, "Total liabilities", r.totals.liabilities);
      group("What belongs to the owner", r.equity, "Total equity", r.totals.equity);
      pdf.row(["Liabilities and equity together", money(r.totals.liabilities + r.totals.equity)], { bold: true, line: true });
    }
  }
  pdf.endTable();
  pdf.gap(14);
  pdf.text("Made by AIBOS from the company's own records. Sales and bills count on their date, whether or not they are paid. VAT is left out of income and costs. Not audited.", { small: true, gray: true });
  return file(Buffer.from(await pdf.save()), "application/pdf", `${title.replace(/ /g, "_")}_${p.toText}.pdf`);
}
