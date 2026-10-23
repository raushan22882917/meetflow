import { applyPlan } from "@/lib/billing";
import { planChangeFor, verifyPaypalWebhook } from "@/lib/paypal";

export async function POST(req: Request) {
  const raw = await req.text();
  if (!(await verifyPaypalWebhook(raw, req.headers))) return new Response("bad signature", { status: 400 });
  const ev = JSON.parse(raw) as { event_type: string; resource?: { id?: string; custom_id?: string; billing_agreement_id?: string; status?: string } };
  const res = ev.resource ?? {};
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
