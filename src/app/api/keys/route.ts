import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { generateKey } from "@/lib/apikey";
import { audit } from "@/lib/audit";

const body = z.object({ name: z.string().trim().min(1).max(60), scopes: z.array(z.enum(["read", "write"])).min(1).default(["read"]) });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const b = body.parse(await req.json());
  if ((await db.apiKey.count({ where: { workspaceId: ctx.workspace.id, revokedAt: null } })) >= 20) throw new HttpError(400, "Key limit reached (20). Revoke unused keys first.");
  const { key, prefix, hash } = generateKey();
  const k = await db.apiKey.create({ data: { workspaceId: ctx.workspace.id, name: b.name, scopes: b.scopes, prefix, hash, createdById: ctx.user.id } });
  await audit(ctx.workspace.id, ctx.user.id, "apikey.created", "apikey", k.id, { scopes: b.scopes });
  return { id: k.id, key }; // plaintext shown once
});

export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const id = new URL(req.url).searchParams.get("id");
  const r = id ? await db.apiKey.updateMany({ where: { id, workspaceId: ctx.workspace.id, revokedAt: null }, data: { revokedAt: new Date() } }) : { count: 0 };
  if (!r.count) throw new HttpError(404, "Not found");
  await audit(ctx.workspace.id, ctx.user.id, "apikey.revoked", "apikey", id!);
  return { ok: true };
});
