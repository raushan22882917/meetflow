import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { sendResetEmail } from "@/lib/authtokens";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/rbac";

const body = z.object({ email: z.string().trim().toLowerCase().email() });

/** Always answers ok so it can't be used to discover which emails have accounts. */
export const POST = handler(async (req: Request) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const { email } = body.parse(await req.json());
  if (!rateLimit(`forgot-ip:${ip}`, 10, 3600_000) || !rateLimit(`forgot:${email}`, 3, 3600_000)) throw new HttpError(429, "Too many requests. Try again later.");
  const u = await db.user.findUnique({ where: { email } });
  // A delivery failure must not change the response (it would reveal which addresses exist); log it for the operator.
  if (u?.passwordHash) await sendResetEmail(email).catch((e) => console.error("[forgot] email failed:", (e as Error).message));
  return { ok: true };
});
