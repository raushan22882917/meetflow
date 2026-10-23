import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { automationInput } from "@/lib/automations";
import { assertSafeWebhookUrl } from "@/lib/outbound";
import { BUSINESS_ONLY } from "@/lib/billing";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  const ctx = await apiCtx("MEMBER");
  const list = await db.automation.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, include: { runs: { orderBy: { createdAt: "desc" }, take: 5 } } });
  return { automations: list };
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  BUSINESS_ONLY(ctx.workspace.plan);
  const b = automationInput.parse(await req.json());
  if ((await db.automation.count({ where: { workspaceId: ctx.workspace.id } })) >= 25) throw new HttpError(400, "You can have up to 25 automations");
  for (const a of b.actions) if (a.type === "webhook") assertSafeWebhookUrl(a.url);
  const a = await db.automation.create({ data: { workspaceId: ctx.workspace.id, name: b.name, enabled: b.enabled, trigger: b.trigger, conditions: b.conditions, actions: b.actions, createdBy: ctx.user.id } });
  await audit(ctx.workspace.id, ctx.user.id, "automation.created", "automation", a.id);
  return { ok: true, id: a.id };
});
