import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { createOrder, encodeCustom, paypalApi, paypalMode, paypalPlanId, paypalReady } from "@/lib/paypal";
import { razorpay, razorpayPlan, stripe, stripePrice } from "@/lib/billing";

const body = z.object({ plan: z.enum(["PRO", "BUSINESS"]), provider: z.enum(["stripe", "razorpay", "paypal"]).default("razorpay"), interval: z.enum(["month", "year"]).default("month") });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const { plan, provider, interval } = body.parse(await req.json());
  const sub = await db.subscription.findUnique({ where: { workspaceId: ctx.workspace.id } });

  if (provider === "paypal") {
    if (!paypalReady()) throw new HttpError(501, "PayPal is not set up yet");
    if (paypalMode() === "order") {
      try {
        const o = await createOrder({ workspaceId: ctx.workspace.id, plan, interval, returnUrl: `${process.env.APP_URL}/billing?success=1`, cancelUrl: `${process.env.APP_URL}/billing` });
        return { url: o.url };
      } catch (e) {
        const msg = (e as Error).message;
        console.error("[paypal] could not start checkout:", msg.slice(0, 300));
        // PayPal refuses to start a payment when the receiving account is restricted: say so plainly instead of a raw error.
        throw new HttpError(503, msg.includes("PAYEE_ACCOUNT_RESTRICTED") ? "USD payments are not available right now. You can pay in rupees instead, or contact support." : "Could not open PayPal. Please try again in a minute.");
      }
    }
    const planId = paypalPlanId(plan, interval);
    if (!planId) throw new HttpError(501, "PayPal is not set up yet");
    const r = await paypalApi<{ id: string; links: { rel: string; href: string }[] }>("/v1/billing/subscriptions", {
      json: {
        plan_id: planId, custom_id: encodeCustom(ctx.workspace.id, plan, interval),
        application_context: { brand_name: "Notemaker", user_action: "SUBSCRIBE_NOW", shipping_preference: "NO_SHIPPING", return_url: `${process.env.APP_URL}/billing?success=1`, cancel_url: `${process.env.APP_URL}/billing` },
      },
    });
    const url = r.links.find((l) => l.rel === "approve")?.href;
    if (!url) throw new HttpError(502, "PayPal did not return a payment link");
    await db.subscription.upsert({ where: { workspaceId: ctx.workspace.id }, update: { provider: "paypal", subscriptionId: r.id, status: "created" }, create: { workspaceId: ctx.workspace.id, provider: "paypal", subscriptionId: r.id, status: "created" } });
    return { url };
  }
  if (provider === "stripe") {
    const price = stripePrice(plan);
    if (!process.env.STRIPE_SECRET_KEY || !price) throw new HttpError(501, "Stripe is not configured");
    const s = await stripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      client_reference_id: ctx.workspace.id,
      customer: sub?.provider === "stripe" ? sub.customerId ?? undefined : undefined,
      customer_email: sub?.customerId ? undefined : ctx.user.email ?? undefined,
      subscription_data: { metadata: { workspaceId: ctx.workspace.id, plan } },
      metadata: { workspaceId: ctx.workspace.id, plan },
      success_url: `${process.env.APP_URL}/billing?success=1`,
      cancel_url: `${process.env.APP_URL}/billing`,
    });
    return { url: s.url };
  }
  const planId = razorpayPlan(plan, interval);
  if (!process.env.RAZORPAY_KEY_ID || !planId) throw new HttpError(501, interval === "year" ? "Yearly billing is not set up yet. Choose monthly, or contact support." : "Razorpay is not configured");
  const r: any = await razorpay().subscriptions.create({ plan_id: planId, total_count: interval === "year" ? 10 : 120, quantity: 1, customer_notify: 1, notes: { workspaceId: ctx.workspace.id, plan, interval } } as never);
  await db.subscription.upsert({ where: { workspaceId: ctx.workspace.id }, update: { provider: "razorpay", subscriptionId: r.id, status: "created" }, create: { workspaceId: ctx.workspace.id, provider: "razorpay", subscriptionId: r.id, status: "created" } });
  return { url: r.short_url };
});
