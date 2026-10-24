import { describe, expect, it } from "vitest";
import { dueRange, pastRange, pick } from "../src/lib/filters";

const now = new Date("2026-10-24T09:30:00Z");
describe("filter windows", () => {
  it("meeting windows include today", () => {
    expect(pastRange("today", now)?.gte.toISOString()).toBe("2026-10-24T00:00:00.000Z");
    expect(pastRange("7d", now)?.gte.toISOString()).toBe("2026-10-18T00:00:00.000Z");
    expect(pastRange("nope", now)).toBeUndefined();
  });
  it("due windows", () => {
    expect(dueRange("overdue", now)).toEqual({ lt: new Date("2026-10-24T00:00:00Z") });
    expect(dueRange("none", now)).toBeNull();
    expect(dueRange("week", now)).toEqual({ gte: new Date("2026-10-24T00:00:00Z"), lt: new Date("2026-10-31T00:00:00Z") });
    expect(dueRange("", now)).toBeUndefined();
  });
  it("ignores values that are not allowed", () => {
    expect(pick("DONE", ["TODO", "DONE"] as const)).toBe("DONE");
    expect(pick("'; drop", ["TODO", "DONE"] as const)).toBeUndefined();
  });
});
