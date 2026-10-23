import { assertAiQuota } from "@/lib/usage";
import { audit } from "@/lib/audit";
import { PLANS } from "@/lib/plans";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { chatComplete } from "@/lib/ai/chat";

const body = z.object({ days: z.number().int().min(1).max(60).default(7), meetingIds: z.array(z.string()).max(30).optional() });

/** Summary across several meetings, built from the notes already stored (cheap: no transcripts are re-read). */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  if (!rateLimit(`digest:${ctx.user.id}`, 6, 60_000)) throw new HttpError(429, "Slow down a little.");
  const b = body.parse(await req.json().catch(() => ({})));
  await assertAiQuota(ctx.workspace.id, ctx.workspace.plan);
  const horizon = PLANS[ctx.workspace.plan].historyDays;
  const since = new Date(Date.now() - Math.min(b.days, horizon ?? 60) * 86400_000);
  const meetings = await db.meeting.findMany({
    where: { workspaceId: ctx.workspace.id, summary: { not: null }, ...(b.meetingIds?.length ? { id: { in: b.meetingIds } } : { startedAt: { gte: since } }) },
    include: { decisions: true, tasks: { where: { status: { in: ["TODO", "IN_PROGRESS", "DONE"] } } } },
    orderBy: { startedAt: "asc" }, take: 30,
  });
  if (!meetings.length) return { digest: "No processed meetings in that period.", meetings: 0, usedAi: false };
  const facts = meetings.map((m) => `## ${m.title} (${m.startedAt.toISOString().slice(0, 10)})\n${m.executiveSummary ?? ""}\n${m.summary}\nDecisions: ${m.decisions.map((d) => d.text).join("; ") || "none"}\nOpen tasks: ${m.tasks.filter((t) => t.status !== "DONE").map((t) => `${t.title} (${t.ownerName ?? "unassigned"})`).join("; ") || "none"}`).join("\n\n").slice(0, 24_000);
  const reply = await chatComplete([
    { role: "system", content: "Write a concise briefing across these meetings for a busy manager: 1) the big picture in 2-3 sentences, 2) decisions made, 3) work still open with owners, 4) risks or recurring issues. Use short bullets. Only use the facts given; do not invent anything." },
    { role: "user", content: facts },
  ], 900).catch(() => null);
  await audit(ctx.workspace.id, ctx.user.id, "digest.built", "meeting", undefined, { meetings: meetings.length });
  const digest = reply?.text.trim() || meetings.map((m) => `• ${m.title}: ${m.executiveSummary ?? m.summary?.split("\n")[0] ?? ""}`).join("\n");
  return { digest, meetings: meetings.length, usedAi: !!reply?.text, tokens: reply?.tokens ?? 0 };
});
