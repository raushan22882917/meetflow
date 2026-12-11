import { Users } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { PLANS, effectiveSeats } from "@/lib/plans";
import { TeamManager } from "./team-manager";

export default async function Team() {
  const ctx = await requireCtx();
  const [members, invites] = await Promise.all([
    workspaceMembers(ctx.workspace.id),
    db.invite.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "asc" } }),
  ]);
  const plan = PLANS[ctx.workspace.plan];
  return (
    <>
      <PageHeader icon={Users} eyebrow="Workspace" title="Team & roles" sub="Invite teammates so tasks from your meetings can be assigned to them. Admins manage everything, Members edit tasks, Viewers read only." />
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
