import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { hashPassword } from "@/lib/password";
import { rateLimit } from "@/lib/ratelimit";

const body = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

export const POST = handler(async (req: Request) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`signup:${ip}`, 10, 3600_000)) throw new HttpError(429, "Too many sign-ups, try later");
  const b = body.parse(await req.json());
  const existing = await db.user.findUnique({ where: { email: b.email } });
  if (existing?.passwordHash) throw new HttpError(409, "An account with this email already exists. Sign in instead.");
  const passwordHash = await hashPassword(b.password);
  // Email verification isn't required: accounts are usable (invites, reminders) straight after sign-up.
  const now = new Date();
  // Existing OAuth-only user adding a password, or a brand-new user.
  if (existing) await db.user.update({ where: { id: existing.id }, data: { passwordHash, name: existing.name ?? b.name, emailVerified: existing.emailVerified ?? now } });
  else await db.user.create({ data: { name: b.name, email: b.email, passwordHash, emailVerified: now } });
  return { ok: true };
});
