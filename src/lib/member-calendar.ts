import { db } from "./db";
import { decryptJson, encryptJson } from "./crypto";
import { api, env } from "./integrations/http";
import type { Tokens } from "./integrations/types";

/** Scopes each person grants for their own calendar: read free/busy and create events as themselves. */
export const MEMBER_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly";

export type BusyWindow = { start: string; end: string };

const norm = (e: string) => e.trim().toLowerCase();

export async function saveMemberCalendar(workspaceId: string, userId: string, tokens: Tokens, email: string | null) {
  const tokensEnc = encryptJson(tokens);
  await db.memberCalendar.upsert({
    where: { workspaceId_userId: { workspaceId, userId } },
    update: { tokensEnc, email },
    create: { workspaceId, userId, tokensEnc, email },
  });
}

export async function disconnectMemberCalendar(workspaceId: string, userId: string) {
  await db.memberCalendar.deleteMany({ where: { workspaceId, userId } });
}

async function refresh(t: Tokens, f: typeof fetch): Promise<Tokens> {
  const r = await api<any>(f, "https://oauth2.googleapis.com/token", {
    form: { client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: t.refreshToken!, grant_type: "refresh_token" },
  });
  return { ...t, accessToken: r.access_token, expiresAt: Date.now() + r.expires_in * 1000 };
}

/** A usable access token for one person's calendar, refreshed when close to expiry. */
export async function memberAccessToken(row: { id: string; tokensEnc: string }, f: typeof fetch = fetch): Promise<string> {
  let t = decryptJson<Tokens>(row.tokensEnc);
  if (t.refreshToken && t.expiresAt && t.expiresAt - Date.now() < 60_000) {
    t = await refresh(t, f);
    await db.memberCalendar.update({ where: { id: row.id }, data: { tokensEnc: encryptJson(t) } });
  }
  return t.accessToken;
}

/** Workspace members, by lowercase email, who have connected their own calendar. */
async function connectedByEmail(workspaceId: string, emails: string[]) {
  const wanted = new Set(emails.map(norm));
  const rows = await db.memberCalendar.findMany({ where: { workspaceId }, include: { user: { select: { email: true } } } });
  const out = new Map<string, { id: string; tokensEnc: string }>();
  for (const r of rows) {
    for (const e of [r.user.email, r.email]) if (e && wanted.has(norm(e))) out.set(norm(e), r);
  }
  return out;
}

/** Who among these emails has connected their own calendar, and who has not. */
export async function calendarCoverage(workspaceId: string, emails: string[]) {
  const map = await connectedByEmail(workspaceId, emails);
  const unique = [...new Set(emails.map(norm))];
  return { connected: unique.filter((e) => map.has(e)), notConnected: unique.filter((e) => !map.has(e)) };
}

/**
 * Busy times for each person who connected their own calendar, read with that person's own permission.
 * People who have not connected are left out and reported by calendarCoverage.
 */
export async function memberBusy(workspaceId: string, emails: string[], timeMin: Date, timeMax: Date, f: typeof fetch = fetch): Promise<Record<string, BusyWindow[]>> {
  const map = await connectedByEmail(workspaceId, emails);
  const out: Record<string, BusyWindow[]> = {};
  await Promise.all([...map.entries()].map(async ([email, row]) => {
    try {
      const token = await memberAccessToken(row, f);
      const r = await api<any>(f, "https://www.googleapis.com/calendar/v3/freeBusy", {
        method: "POST", token,
        json: { timeMin: timeMin.toISOString(), timeMax: timeMax.toISOString(), items: [{ id: "primary" }] },
      });
      const busy = r.calendars?.primary?.busy ?? [];
      out[email] = busy.map((b: any) => ({ start: String(b.start), end: String(b.end) }));
    } catch (e) {
      console.warn("[member-calendar] free/busy failed for", email, (e as Error).message);
    }
  }));
  return out;
}

/** Access token for creating an event as this user, if they connected their calendar. */
export async function memberTokenForUser(workspaceId: string, userId: string): Promise<string | null> {
  const row = await db.memberCalendar.findUnique({ where: { workspaceId_userId: { workspaceId, userId } } });
  return row ? memberAccessToken(row) : null;
}
