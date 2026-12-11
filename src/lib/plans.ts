/**
 * Plan limits: the single source of truth for what each plan includes. Prices: INR includes 18% GST (Razorpay); USD is billed through PayPal.
 * The enum keys stay FREE / PRO / BUSINESS (they live in the database); BUSINESS is sold as "Team Pro".
 */
const ALL_EXPORTS = ["txt", "md", "docx", "srt", "vtt", "json"] as const;

export const PLANS = {
  FREE: {
    name: "Free", inr: 0, inrYear: 0, usd: 0, usdYear: 0,
    seats: 1, recordingMinutes: 60, aiQuestions: 5,
    knowledgeDocs: 0, integrations: 0, historyDays: 30 as number | null, exports: ["txt"] as readonly string[],
    analytics: "none" as "none" | "personal" | "team", automations: false, whatsapp: false,
  },
  PRO: {
    name: "Pro", inr: 999, inrYear: 9990, usd: 12, usdYear: 120,
    seats: 1, recordingMinutes: 8 * 60, aiQuestions: 100,
    knowledgeDocs: 20, integrations: 3, historyDays: null, exports: ALL_EXPORTS as readonly string[],
    analytics: "personal" as const, automations: false, whatsapp: true,
  },
  BUSINESS: {
    name: "Team Pro", inr: 2999, inrYear: 29990, usd: 36, usdYear: 360,
    seats: 5, recordingMinutes: 25 * 60, aiQuestions: 500,
    knowledgeDocs: 200, integrations: Infinity, historyDays: null, exports: ALL_EXPORTS as readonly string[],
    analytics: "team" as const, automations: true, whatsapp: true,
  },
} as const;

export type PlanKey = keyof typeof PLANS;
export const planName = (p: PlanKey) => PLANS[p].name;

/**
 * Launch promotion: while on (the default), the Free plan has unlimited teammates and integrations.
 * Recording hours and AI questions keep their normal limits. End it by setting LAUNCH_PROMO_UNLIMITED=0.
 */
/** The promotion ends with the Google Cloud hackathon credit (valid to 9 Jan 2027). Override with LAUNCH_PROMO_END (ISO date). */
export const LAUNCH_PROMO_END = "2027-01-09T00:00:00+05:30";
export const launchEnd = () => new Date(process.env.LAUNCH_PROMO_END || LAUNCH_PROMO_END);
export const launchUnlimited = (now: Date = new Date()) => process.env.LAUNCH_PROMO_UNLIMITED !== "0" && now < launchEnd();
export const UNLIMITED_SEATS = 1000;
export const effectiveSeats = (plan: PlanKey, now?: Date): number => (plan === "FREE" && launchUnlimited(now) ? UNLIMITED_SEATS : PLANS[plan].seats);
export const effectiveIntegrations = (plan: PlanKey, now?: Date): number => (plan === "FREE" && launchUnlimited(now) ? Infinity : PLANS[plan].integrations);
