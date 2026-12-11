import { createHmac, timingSafeEqual } from "crypto";
import Stripe from "stripe";
import Razorpay from "razorpay";
import type { Plan } from "@prisma/client";
import { db } from "./db";
import { PLANS, effectiveIntegrations } from "./plans";
import { HttpError } from "./rbac";
import { audit } from "./audit";
import { extendPeriod, paypalReady } from "./paypal";
import { notifyUser } from "./notify-inbox";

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
  const limit = effectiveIntegrations(plan);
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


/**
 * A paid PayPal period (one-time payment): applied once per order id, even when the return page and the webhook arrive together.
 * Extends from the current end if the same plan is still running.
 */
export async function applyPaypalPayment(workspaceId: string, plan: Exclude<Plan, "FREE">, interval: "month" | "year", orderId: string) {
  const key = `paypal-order:${orderId}`;
  try { await db.paymentEvent.create({ data: { id: key, type: "order.applied" } }); }
  catch (e) { if ((e as { code?: string }).code === "P2002") return false; throw e; }
  try {
    const sub = await db.subscription.findUnique({ where: { workspaceId } });
    if (sub?.subscriptionId === orderId && sub.status === "active") return false; // applied before this ledger existed
    const end = extendPeriod(sub && sub.plan === plan && sub.status === "active" ? sub.currentPeriodEnd : null, interval);
    await applyPlan(workspaceId, plan, { provider: "paypal", subscriptionId: orderId, status: "active", currentPeriodEnd: end });
    await audit(workspaceId, null, "billing.paypal_paid", "workspace", workspaceId, { orderId, plan, interval });
    return true;
  } catch (e) {
    await db.paymentEvent.delete({ where: { id: key } }).catch(() => {});
    throw e;
  }
}

/**
 * PayPal period payments don't renew by themselves. Remind admins 3 days before the end, and move the workspace to Free when
 * the period is over (data is kept; only the plan limits change).
 */
export async function planExpirySweep(now = new Date()) {
  const subs = await db.subscription.findMany({ where: { provider: "paypal", status: "active", plan: { not: "FREE" }, currentPeriodEnd: { not: null } } });
  let expired = 0, reminded = 0;
  for (const s of subs) {
    const end = s.currentPeriodEnd!;
    const admins = await db.membership.findMany({ where: { workspaceId: s.workspaceId, role: "ADMIN" }, select: { userId: true } });
    if (end <= now) {
      await applyPlan(s.workspaceId, "FREE", { provider: "paypal", subscriptionId: s.subscriptionId ?? undefined, status: "expired" });
      for (const a of admins) await notifyUser({ workspaceId: s.workspaceId, userId: a.userId, type: "system", text: "Your MeetFlow plan has ended and the workspace is on the Free plan. Renew on the Billing page to get your limits back. Nothing was deleted.", href: "/billing" }).catch(() => {});
      expired++;
    } else if (end.getTime() - now.getTime() < 3 * 86400_000) {
      const already = await db.auditLog.count({ where: { workspaceId: s.workspaceId, action: "billing.expiry_reminder", createdAt: { gte: new Date(now.getTime() - 4 * 86400_000) } } });
      if (already) continue;
      for (const a of admins) await notifyUser({ workspaceId: s.workspaceId, userId: a.userId, type: "system", text: `Your plan ends on ${end.toISOString().slice(0, 10)}. Extend it on the Billing page to keep your limits.`, href: "/billing" }).catch(() => {});
      await audit(s.workspaceId, null, "billing.expiry_reminder", "workspace", s.workspaceId);
      reminded++;
    }
  }
  return { expired, reminded };
}
