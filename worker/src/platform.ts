export type Platform = "meet" | "zoom" | "teams";

export function detectPlatform(url: string): Platform | null {
  let h: string;
  try { h = new URL(url).hostname.toLowerCase(); } catch { return null; }
  if (h === "meet.google.com") return "meet";
  if (h === "zoom.us" || h.endsWith(".zoom.us") || h === "zoom.com") return "zoom";
  if (h === "teams.microsoft.com" || h === "teams.live.com" || h.endsWith(".teams.microsoft.com")) return "teams";
  return null;
}

/** https://us02web.zoom.us/j/123456789?pwd=abc  →  https://app.zoom.us/wc/123456789/join?pwd=abc  (browser client, no app install) */
export function zoomWebClientUrl(url: string): string {
  const u = new URL(url);
  const id = u.pathname.match(/\/(?:j|wc\/join|wc)\/(\d{9,12})/)?.[1] ?? u.pathname.match(/(\d{9,12})/)?.[1];
  if (!id) return url;
  const out = new URL(`https://app.zoom.us/wc/${id}/join`);
  const pwd = u.searchParams.get("pwd");
  if (pwd) out.searchParams.set("pwd", pwd);
  return out.toString();
}

/** Strip tracking, keep the join path. Teams then shows "Continue on this browser". */
export function teamsLauncherUrl(url: string): string {
  const u = new URL(url);
  u.searchParams.set("anon", "true");
  return u.toString();
}

export const meetingUrlFor = (p: Platform, url: string) => (p === "zoom" ? zoomWebClientUrl(url) : p === "teams" ? teamsLauncherUrl(url) : url);

/**
 * Participant count from a "People" button label or badge, e.g. "Show everyone (3)", "Participants 2",
 * "open the participants list pane, 4 particpants". Takes the last standalone integer; null when none is shown.
 */
export function parseParticipantCount(text: string | null | undefined): number | null {
  const m = (text ?? "").match(/\d+(?!.*\d)/);
  if (!m) return null;
  const n = Number(m[0]);
  return n >= 0 && n < 100000 ? n : null;
}

/** True when the bot (counted in the number) is the only one left. */
export const isAlone = (count: number | null) => count !== null && count <= 1;

export type PeopleState = "others" | "alone" | "unknown";
/**
 * When should the bot leave because of who is (not) in the call?
 *  - nobody has ever joined: keep waiting up to waitMs, then give up ("nobody-joined");
 *  - people were here and everyone left: leave after aloneMs ("everyone-left");
 *  - the page shows no head-count ("unknown"): never leave on this rule.
 */
export function peopleLeaveReason(o: { state: PeopleState; othersSeen: boolean; aloneForMs: number; waitedMs: number; aloneMs: number; waitMs: number }): "everyone-left" | "nobody-joined" | null {
  if (o.state !== "alone") return null;
  if (o.othersSeen) return o.aloneForMs >= o.aloneMs ? "everyone-left" : null;
  return o.waitedMs >= o.waitMs ? "nobody-joined" : null;
}

/** The bot sat in the lobby for more than a few seconds, so somebody in the call admitted it: people were there. */
export const humanLetBotIn = (admittedAfterMs: number) => admittedAfterMs > 4000;
