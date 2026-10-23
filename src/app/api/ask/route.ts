import { assertAiQuota } from "@/lib/usage";
import { PLANS } from "@/lib/plans";
import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { askMeetings } from "@/lib/ask";
import { audit } from "@/lib/audit";

const body = z.object({
  question: z.string().trim().min(2).max(500),
  meetingId: z.string().optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) })).max(8).optional(),
});

/** Ask a question across the workspace's meetings (or one meeting). Answers cite the transcript lines they came from. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  if (!rateLimit(`ask:${ctx.user.id}`, 20, 60_000)) throw new HttpError(429, "Too many questions. Wait a minute and try again.");
  const b = body.parse(await req.json());
  await assertAiQuota(ctx.workspace.id, ctx.workspace.plan);
  const r = await askMeetings({ workspaceId: ctx.workspace.id, question: b.question, meetingId: b.meetingId, history: b.history, sinceDays: PLANS[ctx.workspace.plan].historyDays });
  await audit(ctx.workspace.id, ctx.user.id, "ask.asked", "meeting", b.meetingId, { usedAi: r.usedAi, tokens: r.tokens });
  return r;
});
