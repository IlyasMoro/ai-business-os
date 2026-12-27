import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import * as common from "@zxcvbn-ts/language-common";

/* What a new password must be. Existing passwords keep working. */

export const MIN_PASSWORD = 10;
/** bcrypt reads no further than this, so a longer one would only look safer. */
const MAX_BYTES = 72;

const checker = new ZxcvbnFactory({ dictionary: common.dictionary, graphs: common.adjacencyGraphs });
/** Guesses a password must stand up to; a common one falls in under a million. */
const ENOUGH_GUESSES = 1e8;

/**
 * Why this password can't be used, or null. `about` is what an attacker
 * already knows: the person's name, email and company.
 */
export function passwordProblem(password: string, about: (string | null | undefined)[] = []): string | null {
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (Buffer.byteLength(password) > MAX_BYTES) return "That password is too long. Use at most 72 characters.";
  const known = [...about, "aibos", "synmart"].flatMap((a) => (a ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 2);
  const guesses = checker.check(password, known).guesses;
  return guesses < ENOUGH_GUESSES ? "That password is too easy to guess. Use three or four words that don't belong together, or a mix nobody would think of." : null;
}
