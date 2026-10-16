import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { TeamManager } from "./team-manager";

export default async function Team() {
  const ctx = await requireCtx();
  const [members, invites] = await Promise.all([workspaceMembers(ctx.workspace.id), db.invite.findMany({ where: { workspaceId: ctx.workspace.id } })]);
  return (
    <>
      <PageHeader title="Team & roles" sub="Admins manage everything · Members edit tasks · Viewers read only." />
      <TeamManager members={members} invites={invites.map((i) => ({ id: i.id, email: i.email, role: i.role }))} me={ctx.user.id} isAdmin={ctx.role === "ADMIN"} />
    </>
  );
}
