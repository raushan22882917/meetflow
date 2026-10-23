import { db } from "./db";
import { sendEmail } from "./comms/email";
import { abs } from "./brand";

/** @mentions: "@priya" (first name or email prefix) or "@priya@acme.com". Only workspace members can be mentioned. */
export function findMentions(body: string, members: { id: string; name: string | null; email: string | null }[]) {
  const tags = [...body.matchAll(/@([\p{L}\p{N}._+-]+(?:@[\w.-]+)?)/gu)].map((m) => m[1].toLowerCase());
  const ids = new Set<string>();
  for (const t of tags) {
    const exact = members.filter((m) => m.email?.toLowerCase() === t);
    const byFirst = members.filter((m) => m.name?.split(/\s+/)[0]?.toLowerCase() === t);
    const byPrefix = members.filter((m) => m.email?.split("@")[0].toLowerCase() === t);
    // A first name shared by several people is ambiguous: don't fall through to a lucky email-prefix match.
    const hit = exact.length ? exact : byFirst.length === 1 ? byFirst : byFirst.length === 0 && byPrefix.length === 1 ? byPrefix : [];
    for (const m of hit) ids.add(m.id);
  }
  return [...ids];
}

/** Put a notice in someone's inbox and email them (email failures never block the action). */
export async function notifyUser(opts: { workspaceId: string; userId: string; type: "mention" | "assigned" | "system"; text: string; href?: string; email?: boolean }) {
  await db.notification.create({ data: { workspaceId: opts.workspaceId, userId: opts.userId, type: opts.type, text: opts.text, href: opts.href } });
  if (opts.email === false) return;
  const u = await db.user.findUnique({ where: { id: opts.userId }, select: { email: true } });
  if (u?.email) await sendEmail(u.email, opts.text, `<p>${opts.text.replace(/[<>&]/g, "")}</p>${opts.href ? `<p><a href="${abs(opts.href)}">Open in Notemaker</a></p>` : ""}`).catch((e) => console.warn("[inbox] email failed", e.message));
}
