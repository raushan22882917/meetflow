import { createHmac, timingSafeEqual } from "crypto";
import Stripe from "stripe";
import Razorpay from "razorpay";
import type { Plan } from "@prisma/client";
import { db } from "./db";
import { PLANS } from "./plans";
import { HttpError } from "./rbac";
import { audit } from "./audit";

let stripeClient: Stripe | null = null;
export const stripe = () => (stripeClient ??= new Stripe(process.env.STRIPE_SECRET_KEY ?? "missing"));
export const razorpay = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID ?? "", key_secret: process.env.RAZORPAY_KEY_SECRET ?? "" });

export const stripePrice = (p: Exclude<Plan, "FREE">) => process.env[`STRIPE_PRICE_${p}`];
export const razorpayPlan = (p: Exclude<Plan, "FREE">) => process.env[`RAZORPAY_PLAN_${p}`];
export const billingConfigured = () => ({ stripe: !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_PRICE_PRO, razorpay: !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_PLAN_PRO });

/** Apply a plan to a workspace + its subscription row (idempotent). */
export async function applyPlan(workspaceId: string, plan: Plan, sub: { provider?: string; customerId?: string; subscriptionId?: string; status?: string; seats?: number; currentPeriodEnd?: Date | null } = {}) {
  await db.workspace.update({ where: { id: workspaceId }, data: { plan } });
  await db.subscription.upsert({
    where: { workspaceId },
    update: { plan, ...sub },
    create: { workspaceId, plan, ...sub },
  });
  await audit(workspaceId, null, "billing.plan_changed", "workspace", workspaceId, { plan, provider: sub.provider ?? null });
}

export async function workspaceIdBySubscription(subscriptionId: string) {
  return (await db.subscription.findFirst({ where: { subscriptionId } }))?.workspaceId ?? null;
}

/** Free plan allows 1 PM/chat integration (calendars don't count). */
export async function assertIntegrationQuota(workspaceId: string, plan: Plan, provider: string) {
  const limit = PLANS[plan].integrations;
  if (limit === Infinity || provider.endsWith("-calendar")) return;
  const rows = await db.integration.findMany({ where: { workspaceId, NOT: { provider: { endsWith: "-calendar" } } } });
  if (!rows.some((r) => r.provider === provider) && rows.length >= limit)
    throw new HttpError(402, `The ${PLANS[plan].name} plan includes ${limit} integration. Upgrade to connect more.`);
}

export const BUSINESS_ONLY = (plan: Plan) => {
  if (plan !== "BUSINESS") throw new HttpError(402, "This feature requires the Business plan");
};

export function verifyRazorpay(raw: string, sig: string | null, secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "") {
  if (!sig || !secret) return false;
  const exp = createHmac("sha256", secret).update(raw).digest("hex");
  return exp.length === sig.length && timingSafeEqual(Buffer.from(exp), Buffer.from(sig));
}

