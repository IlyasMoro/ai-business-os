/* An estimate of PAYE and UIF for a monthly salary, to fill in the
   deductions on a pay run. The figures are SARS's, for one tax year:
   sars.gov.za/tax-rates/income-tax/rates-of-tax-for-individuals.
   Add the new year's block when SARS publishes it (every February); a pay
   run outside the years here gets no estimate rather than a wrong one.

   Not covered, on purpose, and said on screen: bonuses, travel allowance,
   retirement fund contributions and part months. */

type TaxYear = {
  label: string;
  from: string;
  to: string;
  /** Yearly income above `over` is taxed at `rate`, on top of `base`. */
  brackets: { over: number; base: number; rate: number }[];
  rebate: { primary: number; secondary: number; tertiary: number };
  /** A month: the member, the first dependant, then each one more. */
  medical: { member: number; first: number; more: number };
  uif: { rate: number; monthlyCeiling: number };
};

const TAX_YEARS: TaxYear[] = [
  {
    label: "2026/27",
    from: "2026-03-01",
    to: "2027-02-28",
    brackets: [
      { over: 0, base: 0, rate: 0.18 },
      { over: 245_100, base: 44_118, rate: 0.26 },
      { over: 383_100, base: 79_998, rate: 0.31 },
      { over: 530_200, base: 125_599, rate: 0.36 },
      { over: 695_800, base: 185_215, rate: 0.39 },
      { over: 887_000, base: 259_783, rate: 0.41 },
      { over: 1_878_600, base: 666_339, rate: 0.45 },
    ],
    rebate: { primary: 17_820, secondary: 9_765, tertiary: 3_249 },
    medical: { member: 376, first: 376, more: 254 },
    uif: { rate: 0.01, monthlyCeiling: 17_712 },
  },
];

export type AgeGroup = "under65" | "65to74" | "75plus";

/** The tax year a pay run falls in, by its last day ("2026-12-31"), or null. */
export function taxYearFor(day: string): TaxYear | null {
  return TAX_YEARS.find((y) => day >= y.from && day <= y.to) ?? null;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** PAYE and UIF for one month's pay. `medicalPeople` counts the employee. */
export function estimateDeductions(year: TaxYear, monthlyPay: number, age: AgeGroup, medicalPeople: number): { paye: number; uif: number } {
  const yearly = Math.max(0, monthlyPay) * 12;
  const bracket = [...year.brackets].reverse().find((b) => yearly > b.over) ?? year.brackets[0];
  const rebate = year.rebate.primary + (age === "under65" ? 0 : year.rebate.secondary) + (age === "75plus" ? year.rebate.tertiary : 0);
  const people = Math.max(0, Math.floor(medicalPeople));
  const credit = (people >= 1 ? year.medical.member : 0) + (people >= 2 ? year.medical.first : 0) + Math.max(0, people - 2) * year.medical.more;
  const tax = bracket.base + (yearly - bracket.over) * bracket.rate - rebate;
  return {
    paye: cents(Math.max(0, tax / 12 - credit)),
    uif: cents(Math.min(Math.max(0, monthlyPay), year.uif.monthlyCeiling) * year.uif.rate),
  };
}

export type { TaxYear };
