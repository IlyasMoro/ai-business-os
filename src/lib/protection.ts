/* Checks on the rules an owner sets in Security, Protection. Pure. */

export function parseMoney(raw: unknown): number | null {
  const n = Number(String(raw ?? "").replace(/[\sR,]/g, ""));
  return Number.isFinite(n) && n >= 0 && String(raw ?? "").trim() !== "" ? n : null;
}

type Rules = { booksLockedUntil: Date | null; twoPersonPayroll: boolean; twoPersonPurchases: number | null; dayStart: number; dayEnd: number };

/** Why these rules can't be saved, or null. A rule nobody could follow
 * (two people in a company of one) would only stop the work. */
export function protectionProblem(r: Rules, ctx: { buying: boolean; managers: number; people: number; now: Date }): string | null {
  if (r.booksLockedUntil) {
    if (Number.isNaN(r.booksLockedUntil.getTime())) return "Enter a valid date for closing the books.";
    // Today in South Africa, as a plain date.
    const today = new Date(ctx.now.getTime() + 2 * 3_600_000).toISOString().slice(0, 10);
    if (r.booksLockedUntil.toISOString().slice(0, 10) >= today) return "Close the books up to yesterday at the latest, or today's work can't be saved.";
  }
  if (r.twoPersonPayroll && ctx.managers < 2) return "Two people for payroll needs a second owner or admin. Add one under Team first.";
  if (ctx.buying && ctx.people < 2) return "Two people for buying needs a second team member. Add one under Team first.";
  if (ctx.buying && r.twoPersonPurchases === null) return "Enter the amount from which a second person has to receive the order.";
  const hour = (h: number) => Number.isInteger(h) && h >= 0 && h <= 23;
  if (!hour(r.dayStart) || !hour(r.dayEnd) || r.dayStart === r.dayEnd) return "Choose when your working day starts and ends.";
  return null;
}
