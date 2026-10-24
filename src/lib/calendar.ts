import { botEmailFor } from "./bot-account";
import type { Integration } from "@prisma/client";
import { db } from "./db";
import { api, env } from "./integrations/http";
import { adapterCtx } from "./integrations/store";
import type { PMAdapter, Tokens } from "./integrations/types";
import { parseSettings } from "./settings";
import { botProvider, reapStaleBots, startBot } from "./bot";

const MEET_RX = /https?:\/\/[^\s"'<>]*(zoom\.us\/j|meet\.google\.com|teams\.microsoft\.com\/l\/meetup-join|teams\.live\.com\/meet)[^\s"'<>]*/i;
export const findMeetingUrl = (...texts: (string | null | undefined)[]) => texts.map((t) => t?.match(MEET_RX)?.[0]).find(Boolean) ?? null;

export type Attendee = { name: string | null; email: string; status: string | null };
type CalEvent = { id: string; title: string; start: Date; end: Date; url: string | null; seriesKey: string | null; organizerEmail: string | null; attendees: Attendee[]; link: string | null; organizerSelf: boolean };

async function googleEvents(token: string, f: typeof fetch): Promise<CalEvent[]> {
  const q = new URLSearchParams({ timeMin: new Date().toISOString(), timeMax: new Date(Date.now() + 7 * 86400_000).toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "100" });
  const r = await api(f, `https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, { token });
  return (r.items ?? []).filter((e: any) => e.start?.dateTime && e.status !== "cancelled").map((e: any) => ({
    id: e.id, title: e.summary ?? "Meeting", start: new Date(e.start.dateTime), end: new Date(e.end.dateTime),
    url: e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p: any) => p.entryPointType === "video")?.uri ?? findMeetingUrl(e.location, e.description),
    seriesKey: e.recurringEventId ?? null, organizerEmail: e.organizer?.email ?? null,
    attendees: (e.attendees ?? []).filter((a: any) => a.email && !a.resource).map((a: any) => ({ name: a.displayName ?? null, email: String(a.email), status: a.responseStatus ?? null })), link: e.htmlLink ?? null, organizerSelf: !!e.organizer?.self,
  }));
}

async function outlookEvents(token: string, f: typeof fetch): Promise<CalEvent[]> {
  const q = new URLSearchParams({ startDateTime: new Date().toISOString(), endDateTime: new Date(Date.now() + 7 * 86400_000).toISOString(), $top: "100" });
  const r = await api(f, `https://graph.microsoft.com/v1.0/me/calendarView?${q}`, { token, headers: { Prefer: 'outlook.timezone="UTC"' } });
  return (r.value ?? []).filter((e: any) => !e.isCancelled).map((e: any) => ({
    id: e.id, title: e.subject ?? "Meeting", start: new Date(e.start.dateTime + "Z"), end: new Date(e.end.dateTime + "Z"),
    url: e.onlineMeeting?.joinUrl ?? findMeetingUrl(e.body?.content, e.location?.displayName), seriesKey: e.seriesMasterId ?? null, organizerEmail: e.organizer?.emailAddress?.address ?? null,
    attendees: (e.attendees ?? []).filter((a: any) => a.emailAddress?.address).map((a: any) => ({ name: a.emailAddress?.name ?? null, email: String(a.emailAddress.address), status: a.status?.response ?? null })), link: e.webLink ?? null, organizerSelf: false,
  }));
}

export const calendarRefresh: Record<string, NonNullable<PMAdapter["refresh"]>> = {
  "google-calendar": async (t: Tokens, f = fetch) => {
    const r = await api(f, "https://oauth2.googleapis.com/token", { form: { client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: t.refreshToken!, grant_type: "refresh_token" } });
    return { accessToken: r.access_token, refreshToken: t.refreshToken, expiresAt: Date.now() + r.expires_in * 1000 };
  },
  "outlook-calendar": async (t: Tokens, f = fetch) => {
    const r = await api(f, `https://login.microsoftonline.com/${process.env.AZURE_AD_TENANT_ID ?? "common"}/oauth2/v2.0/token`, { form: { client_id: env("AZURE_AD_CLIENT_ID"), client_secret: env("AZURE_AD_CLIENT_SECRET"), refresh_token: t.refreshToken!, grant_type: "refresh_token", scope: "offline_access Calendars.Read" } });
    return { accessToken: r.access_token, refreshToken: r.refresh_token ?? t.refreshToken, expiresAt: Date.now() + r.expires_in * 1000 };
  },
};

/** Pull the next 7 days of events into Meeting rows and schedule the bot for meetings with the toggle on. */
export const botAccountEmail = () => (process.env.BOT_ACCOUNT_EMAIL ?? "").trim().toLowerCase();

/** Add the bot's Google account as a guest (no emails sent), so Meet lets it in without the host admitting it. */
export async function inviteBotToEvent(token: string, eventId: string, existing: Attendee[], f: typeof fetch = fetch, botEmail = botAccountEmail()) {
  const bot = botEmail;
  const attendees = [...existing.map((a) => ({ email: a.email, ...(a.name ? { displayName: a.name } : {}) })), { email: bot, displayName: "Notemaker Bot" }];
  await api(f, `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=none`, { method: "PATCH", token, json: { attendees } });
}

export async function syncCalendars(f: typeof fetch = fetch, workspaceId?: string) {
  const integrations = await db.integration.findMany({ where: { kind: "CALENDAR", ...(workspaceId ? { workspaceId } : {}) }, include: { workspace: true } });
  let upserted = 0, bots = 0, invited = 0;
  await reapStaleBots();
  for (const i of integrations as (Integration & { workspace: { settings: unknown } })[]) {
    try {
      const ctx = await adapterCtx(i, { refresh: calendarRefresh[i.provider] } as PMAdapter, f);
      const events = i.provider === "google-calendar" ? await googleEvents(ctx.tokens.accessToken, f) : await outlookEvents(ctx.tokens.accessToken, f);
      const cal = parseSettings(i.workspace.settings);
      const defaultOn = cal.botDefaultOn;
      const botEmail = (await botEmailFor(i.workspaceId)) || botAccountEmail();
      const members = await db.user.findMany({ where: { memberships: { some: { workspaceId: i.workspaceId } } }, select: { id: true, email: true } });
      for (const e of events) {
        if (!e.url) continue; // only meetings with a video link can have a bot
        const existing = await db.meeting.findFirst({ where: { workspaceId: i.workspaceId, calendarEventId: e.id } });
        // The same Meet link can arrive as a second calendar event (a copy on a teammate's calendar, a re-created invite). Never track it twice.
        if (!existing && (await db.meeting.findFirst({ where: { workspaceId: i.workspaceId, meetingUrl: { startsWith: e.url.split("?")[0] }, scheduledAt: { gte: new Date(e.start.getTime() - 12 * 3600_000), lte: new Date(e.start.getTime() + 12 * 3600_000) }, status: { in: ["SCHEDULED", "RECORDING", "PROCESSING", "REVIEW", "DONE"] } }, select: { id: true } }))) continue;
        const data = { title: e.title, scheduledAt: e.start, meetingUrl: e.url, seriesKey: e.seriesKey, attendees: e.attendees as never, calendarUrl: e.link };
        if (existing) await db.meeting.update({ where: { id: existing.id }, data });
        else {
          const organizerId = members.find((u) => u.email?.toLowerCase() === e.organizerEmail?.toLowerCase())?.id;
          // "organizer" scope: only meetings organised by a workspace member get the bot automatically.
          const auto = defaultOn && (cal.botScope === "all" || !!organizerId);
          await db.meeting.create({ data: { ...data, workspaceId: i.workspaceId, calendarEventId: e.id, status: "SCHEDULED", source: "BOT", botEnabled: auto, startedAt: e.start, organizerId } });
        }
        upserted++;
        // With the user's approval (workspace setting + the extra calendar permission), add the bot as a guest on meetings it will attend.
        const bot = botEmail;
        const scope = String((i.config as { scope?: string } | null)?.scope ?? "");
        if (cal.botSelfInvite && bot && e.organizerSelf && scope.includes("calendar.events") && !e.attendees.some((a) => a.email.toLowerCase() === bot)) {
          const m = await db.meeting.findFirst({ where: { workspaceId: i.workspaceId, calendarEventId: e.id }, select: { botEnabled: true } });
          if (m?.botEnabled) {
            try { await inviteBotToEvent(ctx.tokens.accessToken, e.id, e.attendees, f, botEmail); invited++; }
            catch (err) { console.warn("[calendar] could not invite bot", (err as Error).message.slice(0, 160)); }
          }
        }
      }
      const toJoin = await db.meeting.findMany({ where: { workspaceId: i.workspaceId, status: "SCHEDULED", botEnabled: true, botId: null, meetingUrl: { not: null }, scheduledAt: { gte: new Date(Date.now() - 5 * 60_000), lte: new Date(Date.now() + 7 * 86400_000) } } });
      for (const m of toJoin) {
        if (!botProvider()) break; // no bot backend configured; leave the toggle on and retry once one is
        const b = await startBot({ meetingId: m.id, meetingUrl: m.meetingUrl!, joinAt: m.scheduledAt, workspaceId: i.workspaceId });
        await db.meeting.update({ where: { id: m.id }, data: b });
        bots++;
      }
    } catch (e) {
      console.warn("[calendar]", i.provider, (e as Error).message);
    }
  }
  return { upserted, bots, invited };
}
