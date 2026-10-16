import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

const body = z.object({ timezone: z.string().max(60).optional(), phone: z.string().regex(/^\+?[\d\s-]{7,20}$/).nullable().optional(), name: z.string().min(1).max(80).optional() });

export const PATCH = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const b = body.parse(await req.json());
  if (b.timezone) new Intl.DateTimeFormat("en", { timeZone: b.timezone }); // throws RangeError on bad zone
  await db.user.update({ where: { id: ctx.user.id }, data: b });
  return { ok: true };
});

/**
 * Delete my account. Blocks if I'm the only admin of a workspace that still has other members (transfer admin first).
 * If I'm the only member, the workspace and its data are deleted with me.
 */
export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const { confirm } = z.object({ confirm: z.literal("DELETE") }).parse(await req.json());
  void confirm;
  const mine = await db.membership.findMany({ where: { userId: ctx.user.id }, include: { workspace: { include: { memberships: true } } } });
  for (const m of mine) {
    const others = m.workspace.memberships.filter((x) => x.userId !== ctx.user.id);
    if (m.role === "ADMIN" && others.length && !others.some((x) => x.role === "ADMIN")) throw new HttpError(409, `You're the only admin of "${m.workspace.name}". Make someone else an admin (Team) or remove the other members first.`);
  }
  await db.$transaction(async (tx) => {
    for (const m of mine) if (m.workspace.memberships.length === 1) await tx.workspace.delete({ where: { id: m.workspaceId } });
    await tx.meeting.updateMany({ where: { organizerId: ctx.user.id }, data: { organizerId: null } });
    await tx.apiKey.updateMany({ where: { createdById: ctx.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.user.delete({ where: { id: ctx.user.id } });
  });
  return { ok: true };
});
