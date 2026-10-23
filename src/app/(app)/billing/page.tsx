import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { billingConfigured } from "@/lib/billing";
import { PLANS } from "@/lib/plans";
import { aiQuestionsUsed, recordingMinutesUsed, seatsUsed } from "@/lib/usage";
import { BillingView } from "./billing-view";

export default async function Billing({ searchParams }: { searchParams: { success?: string } }) {
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  const [sub, minutes, questions, seats] = await Promise.all([db.subscription.findUnique({ where: { workspaceId: ws } }), recordingMinutesUsed(ws), aiQuestionsUsed(ws), seatsUsed(ws)]);
  const lim = PLANS[ctx.workspace.plan];
  return (
    <>
      <PageHeader title="Billing" sub="Your plan and what you've used this month. Limits reset on the 1st." />
      {searchParams.success && <p className="mb-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">Thanks! Your plan updates as soon as the payment confirms.</p>}
      <BillingView plan={ctx.workspace.plan} usage={{ minutes, minutesLimit: lim.recordingMinutes, questions, questionsLimit: lim.aiQuestions, seats, seatsLimit: lim.seats }} provider={sub?.provider ?? null} periodEnd={sub?.currentPeriodEnd?.toISOString().slice(0, 10) ?? null} isAdmin={ctx.role === "ADMIN"} configured={billingConfigured()} />
    </>
  );
}
