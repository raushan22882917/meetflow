import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { HttpError } from "@/lib/rbac";
import { botMinutesAllowed } from "@/lib/usage";
import { consentText } from "@/lib/bot/consent";
import { parseSettings } from "@/lib/settings";
import { linkFor } from "@/lib/discord";
import { siteUrl } from "@/lib/brand";
import { audit } from "@/lib/audit";

const body = z.object({ guildId: z.string().max(40), channelName: z.string().max(100), startedBy: z.string().max(100).optional() });

/** A member asked the Discord bot to record their voice channel. Creates the meeting and says how long the bot may stay. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  const link = await linkFor(b.guildId);
  if (!link) throw new HttpError(404, "This Discord server is not linked to a Notemaker workspace yet. Type /notemaker link with the code from Integrations → Discord.");
  const live = await db.meeting.findFirst({ where: { workspaceId: link.workspaceId, botProvider: "discord", status: "RECORDING", botId: `discord_${b.guildId}` }, select: { id: true } });
  if (live) throw new HttpError(409, "Already recording this server's voice call.");
  const allowed = await botMinutesAllowed(link.workspaceId, link.workspace.plan);
  if (allowed <= 0) throw new HttpError(402, "This month's recording hours on your Notemaker plan are used up. Upgrade to record more.");
  const m = await db.meeting.create({ data: { workspaceId: link.workspaceId, title: `Discord: ${b.channelName}`, source: "BOT", status: "RECORDING", botProvider: "discord", botId: `discord_${b.guildId}`, botEnabled: true, botClaimedAt: new Date(), startedAt: new Date() } });
  await audit(link.workspaceId, null, "discord.recording_started", "meeting", m.id, { guildId: b.guildId, by: b.startedBy ?? null });
  return { meetingId: m.id, maxMinutes: allowed, url: `${siteUrl()}/meetings/${m.id}`, consent: consentText(parseSettings(link.workspace.settings).consentMessage) };
});
