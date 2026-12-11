import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { executeGeminiTool } from "@/lib/gemini/tools";

const body = z.object({
  sessionId: z.string().optional(),
  name: z.string().min(1).max(64),
  args: z.record(z.string(), z.unknown()).optional(),
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  if (!rateLimit(`gemini-tool:${ctx.user.id}`, 120, 60_000)) throw new HttpError(429, "Too many voice actions. Wait a minute and try again.");
  const parsed = body.parse(await req.json());

  const result = await executeGeminiTool(
    {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      userEmail: ctx.user.email ?? null,
      userName: ctx.user.name ?? null,
      role: ctx.role,
      plan: ctx.workspace.plan,
    },
    parsed.name,
    parsed.args ?? {},
  );

  if (parsed.sessionId) {
    await db.geminiSession
      .updateMany({
        where: { id: parsed.sessionId, workspaceId: ctx.workspace.id },
        data: { toolCalls: { increment: 1 } },
      })
      .catch(() => {});
  }

  return { result };
});
