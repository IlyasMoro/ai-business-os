import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { certificates } from "@/lib/sars-data";
import { birthFromId, employerProblems, personProblems, taxYearRange } from "@/lib/sars";
import { pdfSheet } from "@/lib/pdf-sheet";
import { contentDisposition } from "@/lib/document-files";
import { formatCurrencyPlain, formatDate } from "@/lib/utils";

/** The yearly certificate for one employee. Only the final one: SARS says
 * the August ones are for SARS and must not go to staff. */
export async function GET(request: Request, { params }: { params: Promise<{ employeeId: string }> }) {
  const session = await requireModuleApi("payroll");
  if (session instanceof Response) return session;
  const { employeeId } = await params;
  const year = Number(new URL(request.url).searchParams.get("year"));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return new NextResponse("Not found", { status: 404 });
  const { employer, list, gone } = await certificates(session.companyId, year, false);
  const c = list.find((x) => x.person.employeeId === employeeId);
  if (!c) return new NextResponse("Not found", { status: 404 });
  const over = taxYearRange(year).to.getTime() + 86_400_000 < Date.now();
  if (employerProblems(employer).length > 0 || personProblems(c).length > 0 || (!over && !gone.has(employeeId))) return new NextResponse("This certificate is not ready yet. The SARS page shows why.", { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const { logoData, logoMimeType } = await db.company.findUniqueOrThrow({ where: { id: session.companyId }, select: { logoData: true, logoMimeType: true } });
  const p = c.person;
  const money = formatCurrencyPlain;
  const at = (x: { street: string | null; suburb: string | null; city: string | null; postalCode: string | null }) => [x.street, x.suburb, x.city, x.postalCode].filter(Boolean).join(", ");
  const birth = p.birthDate ?? (p.idNumber ? birthFromId(p.idNumber) : null);
  const pdf = await pdfSheet({ name: employer.name, address: at(employer), logoData: logoData ? new Uint8Array(logoData) : null, logoMimeType }, `${c.kind} ${year}`, "Employee tax certificate");
  pdf.facts([
    ["Certificate number", c.number],
    ["Year of assessment", String(year)],
    ["Employer's PAYE number", employer.payeNumber ?? ""],
    ["Period employed", `${formatDate(c.from)} to ${formatDate(c.to)}`],
  ]);
  pdf.gap(8);
  pdf.text("Employee", { bold: true });
  pdf.gap(4);
  pdf.facts([
    ["Surname and first names", `${p.surname}, ${p.firstNames}`],
    ["Income tax number", p.taxNumber ?? "Not registered"],
    [p.idNumber ? "Id number" : "Passport number", p.idNumber ?? `${p.passportNumber} (${p.passportCountry})`],
    ["Date of birth", birth ? formatDate(birth) : ""],
    ["Home address", at(p)],
    ["Periods worked", `${c.periodsWorked} of ${c.periodsInYear}`],
  ]);
  pdf.gap(10);
  const cols = [
    { title: "Income", width: 330 },
    { title: "Code", width: 65 },
    { title: "Amount", width: 100, right: true },
  ];
  // SARS wants income in whole rands, cut off, and tax with cents.
  const rand = money(Math.floor(c.gross));
  pdf.table(cols);
  pdf.row(["Income (salary and wages)", "3601", rand]);
  pdf.row(["Gross remuneration", "3699", rand], { bold: true, line: true });
  pdf.endTable();
  pdf.gap(14);
  pdf.table([{ ...cols[0], title: "Tax and contributions" }, ...cols.slice(1)]);
  if (c.kind === "IRP5") pdf.row(["PAYE", "4102", money(c.paye)]);
  if (employer.uifNumber) pdf.row(["UIF, employee and employer", "4141", money(c.uif)]);
  if (employer.sdlNumber) pdf.row(["SDL", "4142", money(c.sdl)]);
  pdf.row(["Total", "4149", money(c.paye + (employer.uifNumber ? c.uif : 0) + (employer.sdlNumber ? c.sdl : 0))], { bold: true, line: true });
  if (c.kind === "IT3(a)") pdf.row(["Reason no PAYE was deducted: income below the tax threshold", "4150", "02"]);
  pdf.endTable();
  pdf.gap(18);
  pdf.text("Keep this certificate for your income tax return. The figures are the ones your employer sends to SARS.", { small: true, gray: true });
  const name = `${c.kind.replace(/[()]/g, "")}-${year}-${p.name.replace(/[^\p{L}\p{N}]+/gu, "-")}.pdf`;
  return new NextResponse(Buffer.from(await pdf.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": contentDisposition("application/pdf", name), "Cache-Control": "private, no-store" } });
}
