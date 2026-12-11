import { z } from "zod";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { slugify } from "@/lib/utils";
import { WS_COOKIE } from "@/lib/session";
import { audit } from "@/lib/audit";

const body = z.object({ name: z.string().min(2).max(60), timezone: z.string().max(60).optional() });

export const POST = handler(async (req: Request) => {
  const session = await getServerSession(authOptions);
  const uid = (session?.user as { id?: string } | undefined)?.id;
  if (!uid) throw new HttpError(401, "Unauthorized");
  const { name, timezone } = body.parse(await req.json());
  const base = slugify(name);
  let slug = base;
  for (let i = 1; await db.workspace.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
  const ws = await db.workspace.create({
    data: {
      name,
      slug,
      memberships: { create: { userId: uid, role: "ADMIN" } },
      subscription: { create: { plan: "FREE" } },
    },
  });
  if (timezone) await db.user.update({ where: { id: uid }, data: { timezone } });
  (await cookies()).set(WS_COOKIE, ws.id, { httpOnly: true, sameSite: "lax", path: "/" });
  await audit(ws.id, uid, "workspace.created", "workspace", ws.id);
  return { id: ws.id };
});
