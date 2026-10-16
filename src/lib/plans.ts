export const PLANS = {
  FREE: { name: "Free", meetingsPerMonth: 5, integrations: 1, whatsapp: false, analytics: false, usd: 0, inr: 0 },
  PRO: { name: "Pro", meetingsPerMonth: Infinity, integrations: Infinity, whatsapp: true, analytics: false, usd: 12, inr: 799 },
  BUSINESS: { name: "Business", meetingsPerMonth: Infinity, integrations: Infinity, whatsapp: true, analytics: true, usd: 25, inr: 1999 },
} as const;

export type PlanKey = keyof typeof PLANS;
