import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { buildRecap } from "@/lib/recap";
import { sendEmail } from "@/lib/comms/email";
import { abs } from "@/lib/brand";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";

async function recapFor(id: string, workspaceId: string) {
  const m = await db.meeting.findFirst({ where: { id, workspaceId }, include: { decisions: true, tasks: { where: { status: { notIn: ["REJECTED", "PENDING_REVIEW"] } }, include: { owner: true } } } });
  if (!m) throw new HttpError(404, "Not found");
  return buildRecap({
    title: m.title, date: m.startedAt.toISOString().slice(0, 10), executiveSummary: m.executiveSummary, summary: m.summary,
    keyPoints: m.keyPoints as string[], decisions: m.decisions.map((d) => ({ text: d.text, decidedBy: d.decidedBy })),
    tasks: m.tasks.map((t) => ({ title: t.title, owner: t.owner?.name ?? t.ownerName, due: t.due?.toISOString().slice(0, 10) })),
    risks: m.risks as string[], openQuestions: m.openQuestions as string[], url: abs(`/meetings/${m.id}`),
  });
}

export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const { subject, text } = await recapFor(params.id, ctx.workspace.id);
  return { subject, text };
});

const body = z.object({ to: z.array(z.string().email()).max(20).optional() });

/** Email the recap to workspace members only (default: just you), so it can't be used to mail strangers. */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  if (!rateLimit(`recap:${ctx.user.id}`, 10, 60_000)) throw new HttpError(429, "Too many emails. Try again in a minute.");
  const { to } = body.parse(await req.json().catch(() => ({})));
  const members = await db.membership.findMany({ where: { workspaceId: ctx.workspace.id }, include: { user: true } });
  const allowed = new Map(members.filter((m) => m.user.email).map((m) => [m.user.email!.toLowerCase(), m.user.email!]));
  const targets = (to?.length ? to : [ctx.user.email ?? ""]).map((e) => e.toLowerCase());
  const bad = targets.filter((e) => !allowed.has(e));
  if (bad.length) throw new HttpError(400, `Only workspace members can receive recaps: ${bad.join(", ")}`);
  const { subject, html } = await recapFor(params.id, ctx.workspace.id);
  for (const e of targets) await sendEmail(allowed.get(e)!, subject, html);
  await audit(ctx.workspace.id, ctx.user.id, "meeting.recap_sent", "meeting", params.id, { count: targets.length });
  return { ok: true, sent: targets.length };
});
