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
