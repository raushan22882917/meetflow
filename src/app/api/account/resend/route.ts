import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { sendVerifyEmail } from "@/lib/authtokens";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/rbac";

export const POST = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  if (!rateLimit(`resend:${ctx.user.id}`, 3, 3600_000)) throw new HttpError(429, "Please wait before requesting another email");
  const u = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  if (u.emailVerified || !u.email) return { ok: true, already: true };
  await sendVerifyEmail(u.email);
  return { ok: true };
});
