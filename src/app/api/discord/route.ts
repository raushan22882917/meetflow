import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { discordConfigured, discordInviteUrl } from "@/lib/discord";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  const links = await db.discordLink.findMany({ where: { workspaceId: ctx.workspace.id }, select: { guildId: true, guildName: true, createdAt: true } });
  return { configured: discordConfigured(), inviteUrl: discordInviteUrl(), links };
});

export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const guildId = new URL(req.url).searchParams.get("guildId") ?? "";
  const r = await db.discordLink.deleteMany({ where: { guildId, workspaceId: ctx.workspace.id } });
  if (!r.count) throw new HttpError(404, "Server not found");
  await audit(ctx.workspace.id, ctx.user.id, "discord.unlinked", "workspace", ctx.workspace.id, { guildId });
  return { ok: true };
});
