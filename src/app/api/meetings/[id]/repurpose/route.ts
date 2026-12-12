import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { AUDIENCES, CHANNELS, LANGUAGES, repurposeMeeting } from "@/lib/repurpose";

const body = z.object({
  audience: z.enum(Object.keys(AUDIENCES) as [keyof typeof AUDIENCES]),
  language: z.enum(Object.keys(LANGUAGES) as [keyof typeof LANGUAGES]),
  channel: z.enum(Object.keys(CHANNELS) as [keyof typeof CHANNELS]),
});

/** Rewrite a meeting's notes for another audience, language and channel. Returns text only; nothing is sent. */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  if (!rateLimit(`repurpose:${ctx.user.id}`, 20, 60_000)) throw new HttpError(429, "Too many requests. Try again in a minute.");
  return repurposeMeeting(ctx.workspace.id, params.id, body.parse(await req.json()));
});
