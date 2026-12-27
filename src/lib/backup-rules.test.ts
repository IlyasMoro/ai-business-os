import { describe, expect, it } from "vitest";
import { backupDue, backupName, backupsToRemove, backupTime } from "./backup-rules";

const now = new Date("2026-12-27T20:00:00Z");
const daysAgo = (n: number) => backupName(new Date(now.getTime() - n * 86_400_000));

describe("backups", () => {
  it("names a file after its moment and back", () => {
    expect(backupName(now)).toBe("aibos/2026-12-27T200000Z.aibos");
    expect(backupTime(backupName(now))).toEqual(now);
    expect(backupTime("photos/cat.jpg")).toBeNull();
  });
  it("is due once a day", () => {
    expect(backupDue([], now)).toBe(true);
    expect(backupDue([daysAgo(0.5), daysAgo(3)], now)).toBe(false);
    expect(backupDue([daysAgo(1)], now)).toBe(true);
  });
  it("keeps 30 days and the first of each month for a year", () => {
    const names = Array.from({ length: 500 }, (_, i) => daysAgo(i));
    const gone = new Set(backupsToRemove(names, now));
    const kept = names.filter((n) => !gone.has(n)).map((n) => n.slice(6, 16));
    expect(names.slice(0, 31).some((n) => gone.has(n))).toBe(false);
    expect(kept).toContain("2026-10-01");
    expect(kept).toContain("2026-01-01");
    expect(kept).not.toContain("2026-10-02");
    expect(kept).not.toContain("2025-11-01");
    expect(kept.length).toBe(31 + 11);
  });
  it("never touches other files or the newest seven", () => {
    expect(backupsToRemove(["photos/cat.jpg", ...Array.from({ length: 7 }, (_, i) => daysAgo(900 + i))], now)).toEqual([]);
  });
});
