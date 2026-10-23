/**
 * Plan limits: the single source of truth for what each plan includes. Prices are in INR and include 18% GST.
 * The enum keys stay FREE / PRO / BUSINESS (they live in the database); BUSINESS is sold as "Team Pro".
 */
const ALL_EXPORTS = ["txt", "md", "docx", "srt", "vtt", "json"] as const;

export const PLANS = {
  FREE: {
    name: "Free", inr: 0, inrYear: 0,
    seats: 1, recordingMinutes: 60, aiQuestions: 5,
    integrations: 0, historyDays: 30 as number | null, exports: ["txt"] as readonly string[],
    analytics: "none" as "none" | "personal" | "team", automations: false, whatsapp: false,
  },
  PRO: {
    name: "Pro", inr: 999, inrYear: 9990,
    seats: 1, recordingMinutes: 8 * 60, aiQuestions: 100,
    integrations: 3, historyDays: null, exports: ALL_EXPORTS as readonly string[],
    analytics: "personal" as const, automations: false, whatsapp: true,
  },
  BUSINESS: {
    name: "Team Pro", inr: 2999, inrYear: 29990,
    seats: 5, recordingMinutes: 25 * 60, aiQuestions: 500,
    integrations: Infinity, historyDays: null, exports: ALL_EXPORTS as readonly string[],
    analytics: "team" as const, automations: true, whatsapp: true,
  },
} as const;

export type PlanKey = keyof typeof PLANS;
export const planName = (p: PlanKey) => PLANS[p].name;
