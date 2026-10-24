import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { saveBotAccount } from "@/lib/bot-account";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  const a = await db.botAccount.findUnique({ where: { workspaceId: ctx.workspace.id }, select: { email: true, updatedAt: true } });
  return { account: a };
});

/** Save the bot's Google account: multipart with "email" and "file" (the google-state.b64 the sign-in script wrote). */
export const PUT = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size > 2_000_000) throw new HttpError(400, "Choose the google-state.b64 file.");
  await saveBotAccount(ctx.workspace.id, String(fd.get("email") ?? ""), await file.text());
  await audit(ctx.workspace.id, ctx.user.id, "bot.account_saved", "workspace", ctx.workspace.id);
  return { ok: true };
});

export const DELETE = handler(async () => {
  const ctx = await apiCtx("ADMIN");
  await db.botAccount.deleteMany({ where: { workspaceId: ctx.workspace.id } });
  await audit(ctx.workspace.id, ctx.user.id, "bot.account_removed", "workspace", ctx.workspace.id);
  return { ok: true };
});
