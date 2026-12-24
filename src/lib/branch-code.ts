/** A short code from a branch's name: "Cape Town" gives CPT, "Athlone" ATH.
 * The first letter, then the consonants; a number is added when `taken`. */
export function suggestBranchCode(name: string, taken: string[] = []): string {
  const letters = name
    .normalize("NFKD")
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase();
  if (!letters) return "";
  const rest = letters.slice(1).replace(/[AEIOU]/g, "").replace(/(.)\1+/g, "$1");
  const code = rest.length >= 2 ? letters[0] + rest.slice(0, 2) : letters.slice(0, 3);
  const used = new Set(taken.map((t) => t.toUpperCase()));
  if (!used.has(code)) return code;
  let n = 2;
  while (used.has(`${code}${n}`)) n++;
  return `${code}${n}`;
}
