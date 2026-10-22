import { describe, expect, it } from "vitest";
import { dayIn, fmtTime } from "../src/lib/tz";

describe("viewer time zone helpers", () => {
  // The Meet test meeting: 22:30 IST on 22 Oct is 17:00 UTC.
  const at = new Date("2026-10-22T17:00:00Z");
  it("shows the calendar time the user scheduled, not UTC", () => {
    expect(fmtTime(at, "Asia/Kolkata")).toBe("10:30 PM");
    expect(fmtTime(at, "UTC")).toBe("5:00 PM");
  });
  it("puts late-evening meetings on the user's own day", () => {
    expect(dayIn(new Date("2026-10-22T20:00:00Z"), "Asia/Kolkata")).toEqual({ y: 2026, m: 10, d: 23 });
    expect(dayIn(new Date("2026-10-22T20:00:00Z"), "UTC")).toEqual({ y: 2026, m: 10, d: 22 });
  });
});
