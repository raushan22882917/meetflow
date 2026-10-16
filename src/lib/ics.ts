import { randomBytes } from "crypto";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";

/** Private calendar feed (subscribe in Google/Apple/Outlook Calendar). Token = encrypted {user, rotating key}. */
export async function feedUrl(userId: string, rotate = false) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  let key = u.icsKey;
  if (!key || rotate) {
    key = randomBytes(12).toString("hex");
    await db.user.update({ where: { id: userId }, data: { icsKey: key } });
  }
  return `${process.env.APP_URL}/api/ics/${encrypt(JSON.stringify({ u: userId, k: key }))}`;
}

export async function userFromToken(token: string) {
  try {
    const { u, k } = JSON.parse(decrypt(token)) as { u: string; k: string };
    const user = await db.user.findUnique({ where: { id: u } });
    return user && user.icsKey === k ? user : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
/** RFC 5545 lines must be ≤75 octets; fold with CRLF + space. */
const fold = (l: string) => (l.length <= 74 ? l : l.match(/.{1,73}/g)!.join("\r\n "));

export function buildIcs(tasks: { id: string; title: string; description: string | null; due: Date; priority: string; status: string; workspaceName: string }[], name: string) {
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Promisely//Tasks//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const t of tasks) {
    const start = new Date(Date.UTC(t.due.getUTCFullYear(), t.due.getUTCMonth(), t.due.getUTCDate()));
    const end = new Date(start.getTime() + 86400000);
    out.push("BEGIN:VEVENT", `UID:${t.id}@actionflow`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(end)}`,
      `SUMMARY:${esc(`${t.status === "DONE" ? "✓ " : "☐ "}${t.title}`)}`, `DESCRIPTION:${esc(`${t.workspaceName} · priority ${t.priority.toLowerCase()}${t.description ? `\n${t.description}` : ""}`)}`,
      `URL:${process.env.APP_URL}/tasks`, `STATUS:${t.status === "DONE" ? "CONFIRMED" : "TENTATIVE"}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  out.push("END:VCALENDAR");
  return out.map(fold).join("\r\n") + "\r\n";
}
