import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { applyPlan, billingConfigured } from "@/lib/billing";
import { decodeCustom, paypalApi, paypalConfigured } from "@/lib/paypal";
import { PLANS } from "@/lib/plans";
import { aiQuestionsUsed, recordingMinutesUsed, seatsUsed } from "@/lib/usage";
import { BillingView } from "./billing-view";

export default async function Billing({ searchParams }: { searchParams: { success?: string; subscription_id?: string } }) {
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  let justPaid = false;
  // Back from PayPal: confirm the subscription ourselves so the plan changes now, without waiting for the webhook.
  if (searchParams.subscription_id && paypalConfigured()) {
    try {
      const sub = await paypalApi<{ status: string; custom_id?: string; id: string }>(`/v1/billing/subscriptions/${encodeURIComponent(searchParams.subscription_id)}`);
      const c = decodeCustom(sub.custom_id);
      if (c && c.workspaceId === ws && sub.status === "ACTIVE") { await applyPlan(ws, c.plan, { provider: "paypal", subscriptionId: sub.id, status: "active" }); justPaid = true; }
    } catch { /* the webhook will still apply it */ }
  }
  const plan = justPaid ? (await db.workspace.findUniqueOrThrow({ where: { id: ws }, select: { plan: true } })).plan : ctx.workspace.plan;
  const [sub, minutes, questions, seats] = await Promise.all([db.subscription.findUnique({ where: { workspaceId: ws } }), recordingMinutesUsed(ws), aiQuestionsUsed(ws), seatsUsed(ws)]);
  const lim = PLANS[plan];
  return (
    <>
      <PageHeader title="Billing" sub="Your plan and what you've used this month. Limits reset on the 1st." />
      {searchParams.success && <p className="mb-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">Thanks! Your plan updates as soon as the payment confirms.</p>}
      <BillingView plan={plan} usage={{ minutes, minutesLimit: lim.recordingMinutes, questions, questionsLimit: lim.aiQuestions, seats, seatsLimit: lim.seats }} provider={sub?.provider ?? null} periodEnd={sub?.currentPeriodEnd?.toISOString().slice(0, 10) ?? null} isAdmin={ctx.role === "ADMIN"} configured={billingConfigured()} />
    </>
  );
}
