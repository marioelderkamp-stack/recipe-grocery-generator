import { afterEach, describe, expect, it } from "vitest";
import { addDays, dayOfMonth, formatDay, todayKey, weekDays, weekStartOf, weekdayOf } from "./dates.js";

const originalZone = process.env.TZ;
afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

describe("todayKey", () => {
  // Just after midnight and just before it: the moments a UTC-based date is off by a day.
  it.each([
    ["Europe/Amsterdam", "2026-12-22T23:30:00Z", "2026-12-23"],
    ["Europe/Amsterdam", "2026-12-23T22:59:00Z", "2026-12-23"],
    ["Europe/Amsterdam", "2026-07-01T22:30:00Z", "2026-07-02"],
    ["UTC", "2026-12-23T00:00:00Z", "2026-12-23"],
    ["America/New_York", "2026-12-23T03:00:00Z", "2026-12-22"],
  ])("is the calendar day in %s at %s", (zone, instant, expected) => {
    process.env.TZ = zone;
    expect(todayKey(new Date(instant))).toBe(expected);
  });
});

describe("addDays", () => {
  it("crosses month and year boundaries, both ways", () => {
    expect(addDays("2026-08-30", 3)).toBe("2026-09-02");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("is not thrown off by the daylight-saving switches", () => {
    process.env.TZ = "Europe/Amsterdam";
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-10-24", 7)).toBe("2026-10-31");
  });
});

describe("weeks", () => {
  it("start on Sunday", () => {
    expect(weekStartOf("2026-12-23")).toBe("2026-12-20");
    expect(weekStartOf("2026-12-20")).toBe("2026-12-20");
    expect(weekStartOf("2026-12-26")).toBe("2026-12-20");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-27");
  });

  it("have seven consecutive days", () => {
    const days = weekDays("2026-12-27");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-12-27");
    expect(days[6]).toBe("2027-01-02");
    expect(days.map(weekdayOf)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe("formatting", () => {
  it("writes a day the Dutch way", () => {
    expect(formatDay("2026-03-01")).toBe("1 mrt");
    expect(formatDay("2026-12-26")).toBe("26 dec");
    expect(dayOfMonth("2026-12-06")).toBe(6);
  });
});
