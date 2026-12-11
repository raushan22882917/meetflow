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

  it("never changes paid plans", () => {
    expect(effectiveSeats("PRO")).toBe(PLANS.PRO.seats);
    expect(effectiveSeats("BUSINESS")).toBe(PLANS.BUSINESS.seats);
  });
});
