import { assertSeatAvailable } from "@/lib/usage";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { sendEmail } from "@/lib/comms/email";

const invite = z.object({ email: z.string().email(), role: z.enum(["ADMIN", "MEMBER", "VIEWER"]).default("MEMBER") });
const patch = z.object({ membershipId: z.string(), role: z.enum(["ADMIN", "MEMBER", "VIEWER"]) });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const { email, role } = invite.parse(await req.json());
  const e = email.toLowerCase();
  const existing = await db.user.findUnique({ where: { email: e } });
  const already = existing ? await db.membership.findFirst({ where: { workspaceId: ctx.workspace.id, userId: existing.id } }) : await db.invite.findFirst({ where: { workspaceId: ctx.workspace.id, email: e } });
  if (!already) await assertSeatAvailable(ctx.workspace.id, ctx.workspace.plan); // re-inviting or changing a role never uses a new seat
  if (existing) {
    await db.membership.upsert({
      where: { workspaceId_userId: { workspaceId: ctx.workspace.id, userId: existing.id } },
      update: { role },
      create: { workspaceId: ctx.workspace.id, userId: existing.id, role },
    });
  } else {
    await db.invite.upsert({
      where: { workspaceId_email: { workspaceId: ctx.workspace.id, email: e } },
      update: { role },
      create: { workspaceId: ctx.workspace.id, email: e, role },
    });
    await sendEmail(e, `${ctx.user.name ?? "A teammate"} invited you to ${ctx.workspace.name} on Notemaker`,
      `<p>Join the workspace: <a href="${process.env.APP_URL}/login">${process.env.APP_URL}/login</a> (sign in with ${e}).</p>`);
  }
  await audit(ctx.workspace.id, ctx.user.id, "member.invited", "user", e, { role });
  return { ok: true };
});

export const PATCH = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const { membershipId, role } = patch.parse(await req.json());
  const m = await db.membership.findFirst({ where: { id: membershipId, workspaceId: ctx.workspace.id } });
  if (!m) throw new HttpError(404, "Not found");
  if (m.userId === ctx.user.id && role !== "ADMIN") throw new HttpError(400, "You can't demote yourself");
  await db.membership.update({ where: { id: m.id }, data: { role } });
  await audit(ctx.workspace.id, ctx.user.id, "member.role_changed", "membership", m.id, { role });
  return { ok: true };
});

export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const url = new URL(req.url);
  const inviteId = url.searchParams.get("inviteId");
  if (inviteId) {
    const inv = await db.invite.findFirst({ where: { id: inviteId, workspaceId: ctx.workspace.id } });
    if (!inv) throw new HttpError(404, "Not found");
    await db.invite.delete({ where: { id: inv.id } });
    await audit(ctx.workspace.id, ctx.user.id, "member.invite_revoked", "user", inv.email);
    return { ok: true };
  }
  const id = url.searchParams.get("membershipId");
  const m = id && (await db.membership.findFirst({ where: { id, workspaceId: ctx.workspace.id } }));
  if (!m) throw new HttpError(404, "Not found");
  if (m.userId === ctx.user.id) throw new HttpError(400, "You can't remove yourself");
  await db.membership.delete({ where: { id: m.id } });
  await audit(ctx.workspace.id, ctx.user.id, "member.removed", "membership", m.id);
  return { ok: true };
});
