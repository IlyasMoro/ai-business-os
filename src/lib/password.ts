import bcrypt from "bcryptjs";

/** How hard each guess is for someone with a stolen database. */
const ROUNDS = 12;

export function hashPassword(password: string) {
  return bcrypt.hash(password, ROUNDS);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

/** Older passwords were kept with less work; they are redone at sign in. */
export const needsRehash = (hash: string) => bcrypt.getRounds(hash) < ROUNDS;

/** Checked when the email is unknown, so both answers take equally long. */
let nobody: Promise<string> | undefined;
export async function pretendToVerify(password: string) {
  await bcrypt.compare(password, await (nobody ??= bcrypt.hash("nobody", ROUNDS)));
}
