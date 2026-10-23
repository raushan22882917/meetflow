import { describe, expect, it } from "vitest";
import { nextDue } from "../src/lib/recurrence";

const d = (s: string) => new Date(`${s}T17:00:00Z`);
describe("recurring tasks", () => {
  const now = d("2026-10-22");
  it("adds one interval to the previous due date", () => {
    expect(nextDue(d("2026-10-22"), "daily", now).toISOString().slice(0, 10)).toBe("2026-10-23");
    expect(nextDue(d("2026-10-22"), "weekly", now).toISOString().slice(0, 10)).toBe("2026-10-29");
    expect(nextDue(d("2026-10-22"), "monthly", now).toISOString().slice(0, 10)).toBe("2026-11-22");
  });
  it("clamps month ends instead of rolling into the next month", () => {
    expect(nextDue(d("2026-01-31"), "monthly", d("2026-01-31")).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
  it("never creates an occurrence in the past for a long-overdue task", () => {
    const n = nextDue(d("2026-09-01"), "weekly", now);
    expect(n.getTime()).toBeGreaterThanOrEqual(now.getTime() - 86400_000);
    expect(n.toISOString().slice(0, 10)).toBe("2026-10-27");
  });
  it("starts from today when the task had no due date", () => {
    expect(nextDue(null, "daily", now).toISOString().slice(0, 10)).toBe("2026-10-23");
  });
});
