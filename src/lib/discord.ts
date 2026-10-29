import { db } from "./db";
import { HttpError } from "./rbac";

export const discordConfigured = () => !!process.env.DISCORD_CLIENT_ID;
/** Invite link for the bot: View Channel, Send Messages and Connect (voice). Slash commands need the applications.commands scope. */
export const discordInviteUrl = () => (process.env.DISCORD_CLIENT_ID ? `https://discord.com/oauth2/authorize?client_id=${process.env.DISCORD_CLIENT_ID}&scope=bot%20applications.commands&permissions=1051648` : null);

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export function newCode(len = 6) {
  const b = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join("");
}

export async function createLinkCode(workspaceId: string) {
  await db.discordLinkCode.deleteMany({ where: { OR: [{ workspaceId }, { expiresAt: { lt: new Date() } }] } });
  const code = newCode();
  await db.discordLinkCode.create({ data: { code, workspaceId, expiresAt: new Date(Date.now() + 15 * 60_000) } });
  return code;
}

/** Redeem a code typed in Discord. Linking a server that is already linked moves it to the new workspace. */
export async function redeemLinkCode(raw: string, guildId: string, guildName: string) {
  const code = raw.trim().toUpperCase();
  const row = await db.discordLinkCode.findUnique({ where: { code } });
  if (!row || row.expiresAt < new Date()) throw new HttpError(400, "That code is wrong or expired. Make a new one in Notemaker → Integrations → Discord.");
  const ws = await db.workspace.findUnique({ where: { id: row.workspaceId }, select: { name: true } });
  await db.discordLink.upsert({ where: { guildId }, create: { guildId, workspaceId: row.workspaceId, guildName }, update: { workspaceId: row.workspaceId, guildName } });
  await db.discordLinkCode.delete({ where: { code } });
  return { workspaceName: ws?.name ?? "your workspace" };
}

export const linkFor = (guildId: string) => db.discordLink.findUnique({ where: { guildId }, include: { workspace: true } });

/** Discord messages are capped at 2000 characters. */
export const clip = (s: string, n = 1900) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
