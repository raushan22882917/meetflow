import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/rbac";
import { getDrivePickerConfig, syncGoogleDocToKnowledge } from "@/lib/google-workspace";

/** Short-lived, Drive-only credentials for Google's file picker. Never cached. */
export const GET = handler(async () => {
  const ctx = await apiCtx("MEMBER");
  if (!rateLimit(`picker:${ctx.user.id}`, 30, 60_000)) throw new HttpError(429, "Too many requests. Try again in a minute.");
  const cfg = await getDrivePickerConfig(ctx.workspace.id);
  return new Response(JSON.stringify(cfg), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
});

const syncBody = z.object({ fileId: z.string().min(1).max(200) });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const { fileId } = syncBody.parse(await req.json());
  const doc = await syncGoogleDocToKnowledge(ctx.workspace.id, ctx.user.id, fileId);
  return { doc };
});
