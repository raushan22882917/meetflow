import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { consumeToken } from "@/lib/authtokens";
import { hashPassword } from "@/lib/password";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/rbac";

const body = z.object({ email: z.string().trim().toLowerCase().email(), token: z.string().min(20).max(100), password: z.string().min(8).max(200) });

export const POST = handler(async (req: Request) => {
  const b = body.parse(await req.json());
  if (!rateLimit(`reset:${b.email}`, 10, 3600_000)) throw new HttpError(429, "Too many attempts");
  if (!(await consumeToken("reset", b.email, b.token))) throw new HttpError(400, "This reset link is invalid or has expired. Request a new one.");
  // A reset proves control of the mailbox, so it also verifies the email.
  await db.user.update({ where: { email: b.email }, data: { passwordHash: await hashPassword(b.password), emailVerified: new Date() } });
  return { ok: true };
});
