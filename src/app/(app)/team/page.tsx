import { Users } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { PLANS, effectiveSeats, launchUnlimited, launchEnd } from "@/lib/plans";
import { TeamManager } from "./team-manager";

export default async function Team() {
  const ctx = await requireCtx();
  const [members, invites] = await Promise.all([
    workspaceMembers(ctx.workspace.id),
    db.invite.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "asc" } }),
  ]);
  const plan = PLANS[ctx.workspace.plan];
  const over = ctx.workspace.plan === "FREE" && launchUnlimited() && members.length > PLANS.FREE.seats;
  const endsOn = launchEnd().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return (
    <>
      <PageHeader icon={Users} eyebrow="Workspace" title="Team & roles" sub="Invite teammates so tasks from your meetings can be assigned to them. Admins manage everything, Members edit tasks, Viewers read only." />
      {over && <p className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-4 py-3 text-sm text-amber-300">The free launch period ends on {endsOn}. After that the Free plan includes {PLANS.FREE.seats} user, so the other {members.length - PLANS.FREE.seats} {members.length - PLANS.FREE.seats === 1 ? "person" : "people"} will lose access until the workspace upgrades to Team Pro. Nothing is deleted.</p>}
      <TeamManager
        members={members}
        invites={invites.map((i) => ({ id: i.id, email: i.email, role: i.role }))}
        me={ctx.user.id}
        isAdmin={ctx.role === "ADMIN"}
        seats={{ used: members.length + invites.length, limit: effectiveSeats(ctx.workspace.plan), plan: plan.name }}
      />
    </>
  );
}
