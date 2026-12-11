import { afterEach, describe, expect, it } from "vitest";
import { effectiveIntegrations, effectiveSeats, launchUnlimited, UNLIMITED_SEATS, PLANS } from "../src/lib/plans";

afterEach(() => { delete process.env.LAUNCH_PROMO_UNLIMITED; });

describe("launch promotion", () => {
  it("is on by default: Free has unlimited teammates and integrations", () => {
    expect(launchUnlimited()).toBe(true);
    expect(effectiveSeats("FREE")).toBe(UNLIMITED_SEATS);
    expect(effectiveIntegrations("FREE")).toBe(Infinity);
  });

  it("can be switched off, restoring the normal Free limits", () => {
    process.env.LAUNCH_PROMO_UNLIMITED = "0";
    expect(effectiveSeats("FREE")).toBe(PLANS.FREE.seats);
    expect(effectiveIntegrations("FREE")).toBe(PLANS.FREE.integrations);
  });

  it("ends automatically on 9 January 2027 when the credit ends", () => {
    const before = new Date("2027-01-08T12:00:00+05:30");
    const after = new Date("2027-01-09T00:00:01+05:30");
    expect(effectiveSeats("FREE", before)).toBe(UNLIMITED_SEATS);
    expect(effectiveSeats("FREE", after)).toBe(PLANS.FREE.seats);
    expect(effectiveIntegrations("FREE", after)).toBe(PLANS.FREE.integrations);
  });

  it("never changes paid plans", () => {
    expect(effectiveSeats("PRO")).toBe(PLANS.PRO.seats);
    expect(effectiveSeats("BUSINESS")).toBe(PLANS.BUSINESS.seats);
  });
});
