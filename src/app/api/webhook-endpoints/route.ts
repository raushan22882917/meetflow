import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { EVENT_NAMES, assertSafeWebhookUrl, newSecret, sendTestEvent } from "@/lib/outbound";
import { audit } from "@/lib/audit";

const events = z.array(z.enum(EVENT_NAMES)).min(1);
const create = z.object({ url: z.string().url().max(500), events: events.default([...EVENT_NAMES]) });
const patch = z.object({ id: z.string(), active: z.boolean().optional(), events: events.optional(), test: z.boolean().optional() });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const b = create.parse(await req.json());
  if ((await db.webhookEndpoint.count({ where: { workspaceId: ctx.workspace.id } })) >= 10) throw new HttpError(400, "Endpoint limit reached (10)");
  const ep = await db.webhookEndpoint.create({ data: { workspaceId: ctx.workspace.id, url: assertSafeWebhookUrl(b.url), events: b.events, secret: newSecret() } });
  await audit(ctx.workspace.id, ctx.user.id, "webhook.created", "webhook", ep.id);
  return { id: ep.id };
});

export const PATCH = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const { id, test, ...data } = patch.parse(await req.json());
  if (test) return sendTestEvent(id, ctx.workspace.id);
  const r = await db.webhookEndpoint.updateMany({ where: { id, workspaceId: ctx.workspace.id }, data: { ...data, ...(data.active ? { failures: 0 } : {}) } });
  if (!r.count) throw new HttpError(404, "Not found");
  return { ok: true };
});

export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = await db.webhookEndpoint.deleteMany({ where: { id, workspaceId: ctx.workspace.id } });
  if (!r.count) throw new HttpError(404, "Not found");
  await audit(ctx.workspace.id, ctx.user.id, "webhook.deleted", "webhook", id);
  return { ok: true };
});
