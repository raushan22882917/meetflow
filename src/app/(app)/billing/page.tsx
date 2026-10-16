import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { billingConfigured } from "@/lib/billing";
import { BillingView } from "./billing-view";

export default async function Billing({ searchParams }: { searchParams: { success?: string } }) {
  const ctx = await requireCtx();
  const [sub, seats, meetingsThisMonth] = await Promise.all([
    db.subscription.findUnique({ where: { workspaceId: ctx.workspace.id } }),
    db.membership.count({ where: { workspaceId: ctx.workspace.id } }),
    db.meeting.count({ where: { workspaceId: ctx.workspace.id, createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } } }),
  ]);
  return (
    <>
      <PageHeader title="Billing" sub="Per-user pricing. Seats follow your team size." />
      {searchParams.success && <p className="mb-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">Thanks! Your plan updates as soon as the payment confirms.</p>}
      <BillingView plan={ctx.workspace.plan} seats={seats} meetings={meetingsThisMonth} provider={sub?.provider ?? null} periodEnd={sub?.currentPeriodEnd?.toISOString().slice(0, 10) ?? null} isAdmin={ctx.role === "ADMIN"} configured={billingConfigured()} />
    </>
  );
}
