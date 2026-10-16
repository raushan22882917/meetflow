import type Stripe from "stripe";
import { applyPlan, stripe, workspaceIdBySubscription } from "@/lib/billing";
import type { Plan } from "@prisma/client";

const planOf = (v?: string | null): Plan => (v === "BUSINESS" ? "BUSINESS" : v === "PRO" ? "PRO" : "FREE");

export async function POST(req: Request) {
  const raw = await req.text();
  let ev: Stripe.Event;
  try {
    ev = stripe().webhooks.constructEvent(raw, req.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET ?? "");
  } catch {
    return new Response("bad signature", { status: 400 });
  }
  if (ev.type === "checkout.session.completed") {
    const s = ev.data.object as Stripe.Checkout.Session;
    const ws = s.client_reference_id ?? s.metadata?.workspaceId;
    if (ws) await applyPlan(ws, planOf(s.metadata?.plan), { provider: "stripe", customerId: String(s.customer), subscriptionId: String(s.subscription), status: "active" });
  } else if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
    const sub = ev.data.object as Stripe.Subscription;
    const ws = sub.metadata?.workspaceId ?? (await workspaceIdBySubscription(sub.id));
    if (ws) {
      const active = ev.type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(sub.status);
      const periodEnd = (sub.items.data[0] as { current_period_end?: number } | undefined)?.current_period_end;
      await applyPlan(ws, active ? planOf(sub.metadata?.plan) : "FREE", { provider: "stripe", status: sub.status, seats: sub.items.data[0]?.quantity ?? 1, currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null });
    }
  }
  return Response.json({ received: true });
}
