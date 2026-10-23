import { createHmac, timingSafeEqual } from "crypto";
import Stripe from "stripe";
import Razorpay from "razorpay";
import type { Plan } from "@prisma/client";
import { db } from "./db";
import { PLANS } from "./plans";
import { HttpError } from "./rbac";
import { audit } from "./audit";
import { paypalReady } from "./paypal";

let stripeClient: Stripe | null = null;
export const stripe = () => (stripeClient ??= new Stripe(process.env.STRIPE_SECRET_KEY ?? "missing"));
export const razorpay = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID ?? "", key_secret: process.env.RAZORPAY_KEY_SECRET ?? "" });

export const stripePrice = (p: Exclude<Plan, "FREE">) => process.env[`STRIPE_PRICE_${p}`];
/** Razorpay plan ids: RAZORPAY_PLAN_PRO / RAZORPAY_PLAN_BUSINESS (monthly) and the same with _ANNUAL for yearly billing. */
export const razorpayPlan = (p: Exclude<Plan, "FREE">, interval: "month" | "year" = "month") => process.env[`RAZORPAY_PLAN_${p}${interval === "year" ? "_ANNUAL" : ""}`];
export const billingConfigured = () => ({ paypal: paypalReady(), stripe: !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_PRICE_PRO, razorpay: !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_PLAN_PRO, razorpayAnnual: !!process.env.RAZORPAY_PLAN_PRO_ANNUAL && !!process.env.RAZORPAY_PLAN_BUSINESS_ANNUAL });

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

/** Project-tool and chat integrations are limited by plan (Free 0, Pro 3, Team Pro unlimited). Calendars never count. */
export async function assertIntegrationQuota(workspaceId: string, plan: Plan, provider: string) {
  const limit = PLANS[plan].integrations;
  if (limit === Infinity || provider.endsWith("-calendar")) return;
  const rows = await db.integration.findMany({ where: { workspaceId, NOT: { provider: { endsWith: "-calendar" } } } });
  if (!rows.some((r) => r.provider === provider) && rows.length >= limit)
    throw new HttpError(402, limit === 0 ? `Integrations start on the Pro plan. Upgrade to connect ${provider}.` : `The ${PLANS[plan].name} plan includes ${limit} integrations. Upgrade to Team Pro to connect more.`);
}

export const BUSINESS_ONLY = (plan: Plan) => {
  if (plan !== "BUSINESS") throw new HttpError(402, "This feature is part of the Team Pro plan");
};

export function verifyRazorpay(raw: string, sig: string | null, secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "") {
  if (!sig || !secret) return false;
  const exp = createHmac("sha256", secret).update(raw).digest("hex");
  return exp.length === sig.length && timingSafeEqual(Buffer.from(exp), Buffer.from(sig));
}

