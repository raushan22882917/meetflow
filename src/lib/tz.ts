import { cookies } from "next/headers";

const valid = (tz: string | undefined | null): tz is string => {
  if (!tz) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
};

/** The viewer's time zone: the browser-detected cookie, else the one saved on their profile, else UTC. */
export async function viewerTz(profileTz?: string | null): Promise<string> {
  const c = (await cookies()).get("tz")?.value;
  return valid(c) ? c : valid(profileTz) ? profileTz : "UTC";
}

export const fmtTime = (d: Date, tz: string) => d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", timeZone: tz });
export const fmtDateTime = (d: Date, tz: string) => d.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: tz });
export const fmtWeekdayTime = (d: Date, tz: string) => d.toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: tz });

/** Calendar day (year, month 1-12, day) of an instant as seen in `tz`. */
export function dayIn(d: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day) };
}
