/* When a backup is due and which old ones go. Pure. */

const HOUR = 3_600_000;
const NAME = /^aibos\/(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})Z\.aibos$/;

export const backupName = (at: Date) => `aibos/${at.toISOString().slice(0, 19).replace(/:/g, "")}Z.aibos`;

export function backupTime(name: string): Date | null {
  const m = NAME.exec(name);
  return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`) : null;
}

/** Once a day. Checked every 15 minutes, so a day is a little short of 24 hours. */
export function backupDue(names: string[], now: Date): boolean {
  const last = Math.max(0, ...names.map((n) => backupTime(n)?.getTime() ?? 0));
  return now.getTime() - last >= 23.5 * HOUR;
}

/**
 * The files to remove: all of the last 30 days stay, and the first of each
 * month for a year. Files with another name are never touched, and neither
 * are the newest seven, whatever the clock says.
 */
export function backupsToRemove(names: string[], now: Date): string[] {
  const mine = names.flatMap((name) => {
    const at = backupTime(name);
    return at ? [{ name, at }] : [];
  }).sort((a, b) => a.at.getTime() - b.at.getTime());
  const months = new Set<string>();
  return mine
    .filter(({ at }, i) => {
      const age = now.getTime() - at.getTime();
      const month = at.toISOString().slice(0, 7);
      const firstOfMonth = !months.has(month);
      months.add(month);
      if (i >= mine.length - 7 || age <= 30 * 24 * HOUR) return false;
      return !(firstOfMonth && age <= 366 * 24 * HOUR);
    })
    .map((b) => b.name);
}
