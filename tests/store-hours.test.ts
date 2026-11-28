// Owns: tests for StoreHours (parse "mon-sat": "09:00-21:00", open now / next opening on a fake clock, spoken times).  Talks to: StoreHours.  Must not: touch Lens or read the real clock.
import { describe, expect, it } from "vitest";
import { formatTime, openState, parseHours, parseTime, WeekHours } from "../Assets/Scripts/core/StoreHours";

const SUN = 0, MON = 1, TUE = 2, SAT = 6;
const at = (day: number, hhmm: string) => ({ day, minutes: parseTime(hhmm)! });

function week(raw: unknown): WeekHours {
  const r = parseHours(raw);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.week;
}
function errorsOf(raw: unknown): string[] {
  const r = parseHours(raw);
  return r.ok ? [] : r.errors;
}

describe("parseTime", () => {
  it("reads HH:MM as minutes after midnight", () => {
    expect(parseTime("00:00")).toBe(0);
    expect(parseTime("09:00")).toBe(540);
    expect(parseTime("21:30")).toBe(1290);
    expect(parseTime("23:59")).toBe(1439);
    expect(parseTime("24:00")).toBe(1440);
  });
  it("refuses anything else", () => {
    for (const bad of ["9:00", "09:0", "0900", "24:01", "25:00", "09:60", "ab:cd", " 09:00", "09:00 ", "-1:00", ""]) {
      expect(parseTime(bad), bad).toBe(null);
    }
  });
});

describe("parseHours", () => {
  it("reads days and Monday-first ranges; Sunday is day 0 like Date.getDay", () => {
    const w = week({ "mon-sat": "09:00-21:00", sun: "10:00-18:00" });
    expect(w).toHaveLength(7);
    expect(w[SUN]).toEqual({ open: 600, close: 1080 });
    for (let d = MON; d <= SAT; d++) expect(w[d]).toEqual({ open: 540, close: 1260 });
  });

  it("daily covers every day; a range can end on Sunday", () => {
    expect(week({ daily: "07:00-23:00" }).every((h) => h !== null && h.open === 420 && h.close === 1380)).toBe(true);
    const w = week({ "mon-fri": "07:00-19:00", "sat-sun": "08:00-17:00" });
    expect(w[SUN]).toEqual({ open: 480, close: 1020 });
    expect(w[SAT]).toEqual({ open: 480, close: 1020 });
    expect(w[5]).toEqual({ open: 420, close: 1140 });
  });

  it("days not listed and 'closed' days are closed (null)", () => {
    const w = week({ mon: "closed", "tue-sat": "10:00-19:00" });
    expect(w[MON]).toBe(null);
    expect(w[SUN]).toBe(null);
    expect(w[TUE]).toEqual({ open: 600, close: 1140 });
    expect(week({})).toEqual([null, null, null, null, null, null, null]);
  });

  it("a single-day range and closing at midnight are fine", () => {
    const w = week({ "wed-wed": "10:00-24:00" });
    expect(w[3]).toEqual({ open: 600, close: 1440 });
    expect(w.filter((h) => h !== null)).toHaveLength(1);
  });

  it("rejects a non-object", () => {
    expect(errorsOf(null)).toEqual(["hours must be an object"]);
    expect(errorsOf("mon-sat 9-5")).toEqual(["hours must be an object"]);
    expect(errorsOf(["mon"])).toEqual(["hours must be an object"]);
  });

  it("rejects unknown days and backwards ranges", () => {
    expect(errorsOf({ funday: "09:00-10:00" })).toEqual(['hours: "funday" is not a day, a day range or daily']);
    expect(errorsOf({ "sat-mon": "09:00-10:00" })).toEqual(['hours: "sat-mon" is not a day, a day range or daily']);
    expect(errorsOf({ "mon-": "09:00-10:00" })).toEqual(['hours: "mon-" is not a day, a day range or daily']);
    expect(errorsOf({ "mon-tue-wed": "09:00-10:00" })).toEqual(['hours: "mon-tue-wed" is not a day, a day range or daily']);
    expect(errorsOf({ Mon: "09:00-10:00" })).toEqual(['hours: "Mon" is not a day, a day range or daily']);
  });

  it("rejects bad times and a close not after the open", () => {
    expect(errorsOf({ mon: "9-5" })).toEqual(['hours "mon": "9-5" is not HH:MM-HH:MM or closed']);
    expect(errorsOf({ mon: "09:00-25:00" })).toEqual(['hours "mon": "09:00-25:00" is not HH:MM-HH:MM or closed']);
    expect(errorsOf({ mon: "09:00" })).toEqual(['hours "mon": "09:00" is not HH:MM-HH:MM or closed']);
    expect(errorsOf({ mon: "09:00-10:00-11:00" })).toEqual(['hours "mon": "09:00-10:00-11:00" is not HH:MM-HH:MM or closed']);
    expect(errorsOf({ mon: 9 })).toEqual(['hours "mon": "9" is not HH:MM-HH:MM or closed']);
    expect(errorsOf({ mon: "18:00-09:00" })).toEqual(['hours "mon": opens after it closes']);
    expect(errorsOf({ mon: "09:00-09:00" })).toEqual(['hours "mon": opens after it closes']);
  });

  it("rejects a day listed twice", () => {
    expect(errorsOf({ "mon-fri": "09:00-17:00", fri: "10:00-12:00" })).toEqual(["hours: fri is listed twice"]);
    expect(errorsOf({ daily: "09:00-17:00", sun: "closed" })).toEqual(["hours: sun is listed twice"]);
  });

  it("collects every error", () => {
    expect(errorsOf({ funday: "x", mon: "x" })).toEqual([
      'hours: "funday" is not a day, a day range or daily',
      'hours "mon": "x" is not HH:MM-HH:MM or closed',
    ]);
  });
});

describe("openState (fake clock)", () => {
  const w = week({ "mon-sat": "09:00-21:00", sun: "10:00-18:00" });

  it("open from the opening minute up to (not including) the closing minute", () => {
    expect(openState(w, at(MON, "09:00"))).toEqual({ open: true, closesAt: 1260, next: null });
    expect(openState(w, at(MON, "20:59")).open).toBe(true);
    expect(openState(w, at(MON, "21:00")).open).toBe(false);
    expect(openState(w, at(MON, "08:59")).open).toBe(false);
  });

  it("before opening: opens later today", () => {
    expect(openState(w, at(MON, "07:30"))).toEqual({ open: false, closesAt: null, next: { inDays: 0, day: MON, opensAt: 540 } });
  });

  it("after closing: opens tomorrow; Saturday night wraps to Sunday", () => {
    expect(openState(w, at(MON, "22:00"))).toEqual({ open: false, closesAt: null, next: { inDays: 1, day: TUE, opensAt: 540 } });
    expect(openState(w, at(SAT, "21:00")).next).toEqual({ inDays: 1, day: SUN, opensAt: 600 });
  });

  it("skips closed days", () => {
    const shut = week({ mon: "closed", "tue-sat": "10:00-19:00" });
    expect(openState(shut, at(SUN, "12:00")).next).toEqual({ inDays: 2, day: TUE, opensAt: 600 });
    expect(openState(shut, at(MON, "12:00")).next).toEqual({ inDays: 1, day: TUE, opensAt: 600 });
  });

  it("open only one day a week: after it closes, next week", () => {
    const once = week({ wed: "10:00-12:00" });
    expect(openState(once, at(3, "13:00")).next).toEqual({ inDays: 7, day: 3, opensAt: 600 });
    expect(openState(once, at(4, "13:00")).next).toEqual({ inDays: 6, day: 3, opensAt: 600 });
  });

  it("never open: no next opening", () => {
    expect(openState(week({}), at(MON, "12:00"))).toEqual({ open: false, closesAt: null, next: null });
  });
});

describe("formatTime (what we say)", () => {
  it.each([
    [540, "9 am"],
    [1260, "9 pm"],
    [1290, "9:30 pm"],
    [720, "noon"],
    [750, "12:30 pm"],
    [30, "12:30 am"],
    [65, "1:05 am"],
    [0, "midnight"],
    [1440, "midnight"],
    [1350, "10:30 pm"],
    [659, "10:59 am"],
    [780, "1 pm"],
  ])("%i → %s", (m, text) => {
    expect(formatTime(m)).toBe(text);
  });
});

describe("StoreHours: edges (mutation)", () => {
  it("10 minutes past is :10", () => {
    expect(formatTime(550)).toBe("9:10 am");
  });
});
