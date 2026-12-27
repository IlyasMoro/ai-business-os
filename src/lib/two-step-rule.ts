/* Owners and admins sign in with two steps: a password and a code from their
   phone. They get a week from the first time they are told; after that only
   My account opens until it is on. Pure, used by lib/dal.ts. */

export const TWO_STEP_DAYS = 7;
const DAY = 86_400_000;

export type TwoStepState = { kind: "fine" } | { kind: "tell"; due: Date } | { kind: "soon"; due: Date } | { kind: "now" };

export function twoStepState(
  user: { role: "OWNER" | "ADMIN" | "EMPLOYEE"; twoFactorEnabledAt: Date | null; twoStepDueAt: Date | null },
  required: boolean,
  now: Date
): TwoStepState {
  if (!required || user.role === "EMPLOYEE" || user.twoFactorEnabledAt) return { kind: "fine" };
  if (!user.twoStepDueAt) return { kind: "tell", due: new Date(now.getTime() + TWO_STEP_DAYS * DAY) };
  return user.twoStepDueAt > now ? { kind: "soon", due: user.twoStepDueAt } : { kind: "now" };
}

/** The one page that stays open: where two steps are switched on. Saves are
 * not let through, or any save could be sent to this address instead. */
export const opensWithoutTwoSteps = (path: string | null | undefined, saving: boolean) => path === "/dashboard/account" && !saving;
