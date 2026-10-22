import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const { timezone } = z.object({ timezone: z.string().max(64) }).parse(await req.json());
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch { throw new HttpError(400, "Unknown time zone"); }
  await db.user.update({ where: { id: ctx.user.id }, data: { timezone } });
  return { ok: true };
});
