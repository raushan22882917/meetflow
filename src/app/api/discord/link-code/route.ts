import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { createLinkCode, discordInviteUrl } from "@/lib/discord";

/** A one-time code to type in Discord: /notemaker link <code>. */
export const POST = handler(async () => {
  const ctx = await apiCtx("ADMIN");
  return { code: await createLinkCode(ctx.workspace.id), inviteUrl: discordInviteUrl(), expiresInMinutes: 15 };
});
