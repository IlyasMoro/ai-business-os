import { describe, expect, it } from "vitest";
import { birthFromId, buildCertificates, certificateNumber, emp201, emp201Due, employerProblems, modulus10, payParts, personProblems, sarsFile, taxYearOf, validIdNumber, validPaye, type Employer, type Person } from "./sars";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const employer: Employer = { name: "Synmart, Test (Pty) Ltd", payeNumber: "7230767891", sdlNumber: "L230767891", uifNumber: "U230767891", sicCode: "46301", contactFirst: "Ilyas", contactLast: "Moro", phone: "+27 21 555 0100", email: "pay@example.com", street: "1 Long Street", suburb: null, city: "Cape Town", postalCode: "8001" };
const person = (over: Partial<Person> = {}): Person => ({ employeeId: "a", name: "Anna Smit", firstNames: "Anna Maria Jo", surname: "Smit", idNumber: "8001015009087", passportNumber: null, passportCountry: null, birthDate: null, taxNumber: "0001339050", phone: "082 555 1234", street: "2 Main Road", suburb: "Goodwood", city: null, postalCode: "7460", bankType: 1, bankAccount: "62000000001", bankBranch: "250655", ...over });
const item = (over: object = {}) => ({ employeeId: "a", from: d("2026-03-01"), to: d("2026-03-31"), grossPay: 20_000, deductions: 2377.12, paye: 2200, uif: 177.12, ...over });

describe("number checks, with SARS's own examples", () => {
  it("tax and PAYE numbers", () => {
    expect([modulus10("0001339050"), modulus10("0667056642"), modulus10("0667056643")]).toEqual([true, true, false]);
    expect([validPaye("7230767891"), validPaye("7230767892"), validPaye("0001339050")]).toEqual([true, false, false]);
  });
  it("id numbers", () => {
    expect([validIdNumber("8001015009087"), validIdNumber("8001015009088"), validIdNumber("8013015009087")]).toEqual([true, false, false]);
    expect(birthFromId("8001015009087")).toEqual(d("1980-01-01"));
    expect(birthFromId("0502285009087", d("2026-12-01"))).toEqual(d("2005-02-28"));
  });
});

describe("EMP201", () => {
  it("splits deductions, also for older runs", () => {
    expect(payParts({ grossPay: 20_000, deductions: 2500, paye: 2200, uif: 177.12 })).toEqual({ paye: 2200, uif: 177.12, other: 122.88, guessed: false });
    expect(payParts({ grossPay: 10_000, deductions: 600, paye: null, uif: null })).toEqual({ paye: 500, uif: 100, other: 0, guessed: true });
    expect(payParts({ grossPay: 10_000, deductions: 50, paye: null, uif: null })).toMatchObject({ paye: 50, uif: 0 });
  });
  it("adds both halves of UIF, and SDL only when registered", () => {
    const items = [{ ...item(), month: "2026-03" }, { ...item({ employeeId: "b" }), month: "2026-03" }, { ...item(), month: "2026-04" }];
    expect(emp201(items, true)).toMatchObject([
      { month: "2026-04", people: 1, paye: 2200, uif: 354.24, sdl: 200, total: 2754.24 },
      { month: "2026-03", people: 2, gross: 40_000, paye: 4400, uif: 708.48, sdl: 400, total: 5508.48 },
    ]);
    expect(emp201(items, false)[0]).toMatchObject({ sdl: 0, total: 2554.24 });
  });
  it("is due on the 7th, or the Friday before", () => {
    expect(emp201Due("2026-12")).toEqual(d("2027-01-07"));
    expect(emp201Due("2026-02")).toEqual(d("2026-03-06"));
  });
});

describe("IRP5", () => {
  const make = (over: object = {}) => buildCertificates({ year: 2027, interim: false, paye: "7230767891", paysSdl: true, people: [person()], items: [item(), item({ from: d("2026-04-01"), to: d("2026-04-30") }), item({ to: d("2026-02-28") })], hired: new Map(), ...over });
  it("covers the tax year only", () => {
    const [c] = make();
    expect(c).toMatchObject({ kind: "IRP5", gross: 40_000, paye: 4400, uif: 708.48, sdl: 400, periodsWorked: 2, from: d("2026-03-01"), to: d("2026-04-30") });
    expect([taxYearOf(d("2026-02-28")), taxYearOf(d("2026-03-01"))]).toEqual([2026, 2027]);
  });
  it("is an IT3(a) when no PAYE came off, and starts when the person did", () => {
    const [c] = make({ items: [item({ grossPay: 5000, deductions: 50, paye: 0, uif: 50, to: d("2026-05-31") })], hired: new Map([["a", d("2026-05-04")]]) });
    expect(c).toMatchObject({ kind: "IT3(a)", from: d("2026-05-04") });
    expect(personProblems({ ...c, person: person({ taxNumber: null }) })).toEqual([]);
  });
  it("has a certificate number of 30 characters", () => {
    expect(certificateNumber("7230767891", 2027, "02", "cmabc-123xyz")).toBe("7230767891202702000CMABC123XYZ");
    expect(certificateNumber("7230767891", 2027, "02", "cmabcdefghijklmnopqrst")).toHaveLength(30);
  });
  it("says what is missing in plain words", () => {
    expect(employerProblems(employer)).toEqual([]);
    expect(employerProblems({ ...employer, payeNumber: "123", postalCode: "0000", uifNumber: "U999999999" }).length).toBeGreaterThanOrEqual(3);
    expect(personProblems({ ...make()[0], person: person({ idNumber: null, taxNumber: null, street: null, bankBranch: "1" }) })).toEqual(["id or passport number", "date of birth", "a valid tax number", "home address", "bank account and 6 digit branch code"]);
  });
  it("writes the file the way SARS describes it", () => {
    const lines = sarsFile({ employer, year: 2027, interim: false, certificates: make(), live: true }).trimEnd().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^2010,"Synmart Test \(Pty\) Ltd",2015,"LIVE",2020,7230767891,/);
    expect(lines[0]).toContain('2026,"0215550100"');
    expect(lines[0]).toContain("2030,2027,2031,202702");
    expect(lines[1]).toMatch(/^3010,"72307678912027020000000000000A",3015,"IRP5",3020,"A",3025,2027,3030,"Smit",3040,"Anna Maria",3050,"AM",3060,8001015009087,3080,19800101,3100,0001339050,/);
    // Rand without cents for income, with cents for tax.
    expect(lines[1]).toContain("3601,40000,3699,40000,4102,4400.00,4141,708.48,4142,400.00,4149,5508.48,9999");
    for (const l of lines) expect(l).toMatch(/,9999$/);
    expect(lines[2]).toMatch(/^6010,2,6020,\d+,6030,91016\.96,9999$/);
  });
});
