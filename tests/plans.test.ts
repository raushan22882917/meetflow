import { describe, expect, it } from "vitest";
import { PLANS } from "../src/lib/plans";
import { COMPARE, PLAN_CARDS, inr } from "../src/components/plan-cards";

describe("plans match the published pricing", () => {
  it("prices (GST included) and yearly prices are two months free", () => {
    expect([PLANS.FREE.inr, PLANS.PRO.inr, PLANS.BUSINESS.inr]).toEqual([0, 999, 2999]);
    expect([PLANS.PRO.inrYear, PLANS.BUSINESS.inrYear]).toEqual([9990, 29990]);
    expect(PLANS.PRO.inrYear).toBe(PLANS.PRO.inr * 10);
    expect(PLANS.BUSINESS.inrYear).toBe(PLANS.BUSINESS.inr * 10);
  });
  it("limits: users, recording hours and AI questions", () => {
    expect([PLANS.FREE.seats, PLANS.PRO.seats, PLANS.BUSINESS.seats]).toEqual([1, 1, 5]);
    expect([PLANS.FREE.recordingMinutes, PLANS.PRO.recordingMinutes, PLANS.BUSINESS.recordingMinutes]).toEqual([60, 480, 1500]);
    expect([PLANS.FREE.aiQuestions, PLANS.PRO.aiQuestions, PLANS.BUSINESS.aiQuestions]).toEqual([5, 100, 500]);
  });
  it("feature gates: Free has limited export and no integrations; automations are Team Pro only", () => {
    expect(PLANS.FREE.exports).toEqual(["txt"]);
    expect(PLANS.PRO.exports).toContain("docx");
    expect(PLANS.FREE.integrations).toBe(0);
    expect(PLANS.PRO.integrations).toBe(3);
    expect(PLANS.BUSINESS.integrations).toBe(Infinity);
    expect([PLANS.FREE.analytics, PLANS.PRO.analytics, PLANS.BUSINESS.analytics]).toEqual(["none", "personal", "team"]);
    expect([PLANS.FREE.automations, PLANS.PRO.automations, PLANS.BUSINESS.automations]).toEqual([false, false, true]);
    expect(PLANS.FREE.historyDays).toBe(30);
    expect(PLANS.PRO.historyDays).toBeNull();
  });
  it("the pricing page copy is generated from those limits", () => {
    expect(inr(2999)).toBe("₹2,999");
    expect(inr(0)).toBe("₹0");
    expect(PLAN_CARDS.map((p) => p.name)).toEqual(["Free", "Pro", "Team Pro"]);
    expect(PLAN_CARDS[2].features.join(" ")).toContain("25 hours of recording a month, shared");
    expect(COMPARE.find((r) => r[0] === "Integrations")).toEqual(["Integrations", "—", "3", "Unlimited"]);
    expect(COMPARE.find((r) => r[0] === "Meeting history search")?.[1]).toBe("Last 30 days");
  });
});
