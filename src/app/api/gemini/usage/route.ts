import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { estimateGeminiCostUsd, geminiLiveModel } from "@/lib/ai/gemini";
import { monthStart } from "@/lib/usage";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";

// These numbers are reported by the browser, so treat them as untrusted: bound them so one bad
// request cannot poison the analytics or overflow a database column. A Live session is capped at 30 minutes.
const DAY = 86_400;
const body = z.object({
  sessionId: z.string().max(64).optional(),
  durationSec: z.number().min(0).max(DAY).default(0),
  audioInputSec: z.number().min(0).max(DAY).default(0),
  audioOutputSec: z.number().min(0).max(DAY).default(0),
  inputTokens: z.number().int().min(0).max(50_000_000).default(0),
  outputTokens: z.number().int().min(0).max(50_000_000).default(0),
  toolCalls: z.number().int().min(0).max(10_000).default(0),
  status: z.enum(["active", "ended", "error"]).default("ended"),
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  if (!rateLimit(`gemini-usage:${ctx.user.id}`, 60, 60_000)) throw new HttpError(429, "Too many usage reports");
  const d = body.parse(await req.json());
  const model = geminiLiveModel();
  const costUsd = estimateGeminiCostUsd({
    model,
    inputTokens: d.inputTokens,
    outputTokens: d.outputTokens,
    audioSec: d.audioInputSec + d.audioOutputSec,
  });

  if (d.sessionId) {
    await db.geminiSession.updateMany({
      where: { id: d.sessionId, workspaceId: ctx.workspace.id, userId: ctx.user.id }, // only the person who opened the session can report on it
      data: {
        status: d.status,
        endedAt: d.status === "active" ? null : new Date(),
        durationSec: Math.round(d.durationSec),
        audioInputSec: d.audioInputSec,
        audioOutputSec: d.audioOutputSec,
        inputTokens: d.inputTokens,
        outputTokens: d.outputTokens,
        toolCalls: d.toolCalls,
        costUsd,
      },
    });
  }

  await db.geminiUsageEvent.create({
    data: {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      kind: "live",
      model,
      inputTokens: d.inputTokens,
      outputTokens: d.outputTokens,
      audioSec: d.audioInputSec + d.audioOutputSec,
      toolCalls: d.toolCalls,
      costUsd,
    },
  });

  return { ok: true, costUsd };
});

export const GET = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  const since = monthStart();
  const [events, sessions] = await Promise.all([
    db.geminiUsageEvent.findMany({ where: { workspaceId: ctx.workspace.id, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.geminiSession.findMany({ where: { workspaceId: ctx.workspace.id, startedAt: { gte: since } }, orderBy: { startedAt: "desc" }, take: 50 }),
  ]);

  const totalCostUsd = events.reduce((a, e) => a + e.costUsd, 0);
  const totalTokens = events.reduce((a, e) => a + e.inputTokens + e.outputTokens, 0);
  const totalAudioSec = events.reduce((a, e) => a + e.audioSec, 0);
  const totalToolCalls = events.reduce((a, e) => a + e.toolCalls, 0);

  return {
    totalCostUsd: Number(totalCostUsd.toFixed(4)),
    totalTokens,
    totalAudioMin: Number((totalAudioSec / 60).toFixed(1)),
    totalToolCalls,
    sessionCount: sessions.length,
    sessions,
  };
});
