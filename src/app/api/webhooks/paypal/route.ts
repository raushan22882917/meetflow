import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { applyPaypalPayment, applyPlan } from "@/lib/billing";
import { captureEvent, paypalApi, planChangeFor, refundEvent, verifyPaypalWebhook } from "@/lib/paypal";

type Resource = { id?: string; custom_id?: string; billing_agreement_id?: string; status?: string; amount?: { value?: string; currency_code?: string }; supplementary_data?: { related_ids?: { order_id?: string } } };

/**
 * PayPal webhook. Every delivery is signature-checked with PayPal (verify-webhook-signature against PAYPAL_WEBHOOK_ID) and applied
 * once per event id: PayPal retries until it gets a 2xx, and a replayed event must not extend a plan twice.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!(await verifyPaypalWebhook(raw, req.headers))) return new Response("bad signature", { status: 400 });
  const ev = JSON.parse(raw) as { id?: string; event_type: string; resource?: unknown };
  const key = `paypal:${ev.id ?? ""}`;
  if (ev.id) {
    try { await db.paymentEvent.create({ data: { id: key, type: ev.event_type } }); }
    catch (e) {
      if ((e as { code?: string }).code === "P2002") return Response.json({ ok: true, duplicate: true });
      throw e;
    }
  }
  try {
    await handle(ev.event_type, (ev.resource ?? {}) as Resource);
  } catch (e) {
    // Forget the event so PayPal's retry gets another go.
    if (ev.id) await db.paymentEvent.delete({ where: { id: key } }).catch(() => {});
    console.error("[paypal] webhook failed:", ev.event_type, (e as Error).message.slice(0, 300));
    return new Response("error", { status: 500 });
  }
  return Response.json({ ok: true });
}

/** A workspace deleted after paying can't be updated; skip it instead of failing every PayPal retry. */
const exists = async (id: string) => !!(await db.workspace.findUnique({ where: { id }, select: { id: true } }));

async function handle(type: string, res: Resource) {
  const cap = captureEvent(type, res);
  if (cap && !(await exists(cap.workspaceId))) return;
  if (cap) { await applyPaypalPayment(cap.workspaceId, cap.plan as "PRO" | "BUSINESS", cap.interval, cap.orderId); return; }

  const refund = refundEvent(type, res);
  if (refund) {
    // Recorded for the admin to act on; the plan is left alone because a partial refund or one of several paid periods shouldn't wipe the plan.
    if (await exists(refund.workspaceId))
      await audit(refund.workspaceId, null, `billing.paypal_${refund.kind}`, "workspace", refund.workspaceId, { captureId: res.id ?? null, amount: refund.amount });
    console.warn(`[paypal] payment ${refund.kind} for workspace ${refund.workspaceId}`, refund.amount);
    return;
  }

  // Subscription mode. Payment events carry the subscription id, not the custom id: look the subscription up.
  let custom = res.custom_id;
  if (!custom && res.billing_agreement_id) custom = (await paypalApi<{ custom_id?: string }>(`/v1/billing/subscriptions/${encodeURIComponent(res.billing_agreement_id)}`)).custom_id;
  const change = planChangeFor(type, { custom_id: custom, status: res.status });
  if (change && (await exists(change.workspaceId))) await applyPlan(change.workspaceId, change.plan, { provider: "paypal", subscriptionId: res.billing_agreement_id ?? res.id, status: change.status });
}
