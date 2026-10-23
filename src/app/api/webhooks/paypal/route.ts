import { applyPaypalPayment, applyPlan } from "@/lib/billing";
import { captureEvent, planChangeFor, verifyPaypalWebhook } from "@/lib/paypal";

export async function POST(req: Request) {
  const raw = await req.text();
  if (!(await verifyPaypalWebhook(raw, req.headers))) return new Response("bad signature", { status: 400 });
  const ev = JSON.parse(raw) as { event_type: string; resource?: unknown };
  const res = (ev.resource ?? {}) as { id?: string; custom_id?: string; billing_agreement_id?: string; status?: string; supplementary_data?: { related_ids?: { order_id?: string } } };
  const cap = captureEvent(ev.event_type, res);
  if (cap) { await applyPaypalPayment(cap.workspaceId, cap.plan as "PRO" | "BUSINESS", cap.interval, cap.orderId); return Response.json({ ok: true }); }
  // Payment events carry the subscription id, not the custom id: look the subscription up.
  let custom = res.custom_id;
  if (!custom && res.billing_agreement_id) {
    const { paypalApi } = await import("@/lib/paypal");
    custom = (await paypalApi<{ custom_id?: string }>(`/v1/billing/subscriptions/${res.billing_agreement_id}`).catch(() => ({}) as { custom_id?: string })).custom_id;
  }
  const change = planChangeFor(ev.event_type, { custom_id: custom, status: res.status });
  if (change) await applyPlan(change.workspaceId, change.plan, { provider: "paypal", subscriptionId: res.billing_agreement_id ?? res.id, status: change.status });
  return Response.json({ ok: true });
}
