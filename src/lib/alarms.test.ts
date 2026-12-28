import { expect, it } from "vitest";
import { nextAt, parseTime, sortAlarms } from "./alarms";
import { fromTimeField } from "./month-grid";

it("reads a time the way people type it", () => {
  expect(["9", "930", "9:30", "21h15", "00:05", "24:00", "9:75", "soon", ""].map(parseTime)).toEqual([540, 570, 570, 1275, 5, null, null, null, null]);
});

it("takes today, or tomorrow once that time has passed", () => {
  const now = Date.parse("2026-12-28T23:23:00+02:00");
  expect(nextAt(23 * 60 + 30, now)).toBe(Date.parse("2026-12-28T23:30:00+02:00"));
  expect(nextAt(23, now)).toBe(Date.parse("2026-12-29T00:23:00+02:00"));
});

it("rings what is due, lists what comes and drops what is done", () => {
  const now = 100 * 3_600_000;
  const a = (id: string, minutes: number) => ({ id, title: id, detail: "", at: now + minutes * 60_000 });
  const { ringing, next } = sortAlarms([a("due", 0), a("old", -30), a("soon", 15), a("later", 25 * 60)], [a("missed", -60), a("gone", -1), a("mine", 5)], ["gone"], now);
  expect(ringing.map((x) => x.id)).toEqual(["missed", "due"]);
  expect(next.map((x) => x.id)).toEqual(["mine", "soon"]);
});

it("stores a typed time as South African time", () => {
  expect(fromTimeField("2026-12-29T10:00").toISOString()).toBe("2026-12-29T08:00:00.000Z");
  expect(fromTimeField("2026-12-29").toISOString()).toBe("2026-12-29T00:00:00.000Z");
});
