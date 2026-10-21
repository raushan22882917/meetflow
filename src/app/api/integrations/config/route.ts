import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { parseSettings } from "@/lib/settings";
import { getAdapter, pmAdapters } from "@/lib/integrations/registry";
import { adapterCtx } from "@/lib/integrations/store";
import { assertIntegrationQuota } from "@/lib/billing";
import { validateHookUrl } from "@/lib/comms/hooks";
import { isEnabled } from "@/lib/integrations/enabled";
import { saveIntegration } from "@/lib/integrations/store";
import { backfillUnsynced } from "@/lib/integrations/sync";

const body = z.object({
  provider: z.string(),
  config: z.record(z.string(), z.unknown()).optional(),
  isDefault: z.boolean().optional(),
  userMapping: z.record(z.string(), z.string()).optional(), // userId -> external id
});
const SECRET_KEYS = ["webhookSecret", "webhookToken"];

/** Update non-secret integration config, default-tool flag, or user mapping. */
export const PATCH = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const b = body.parse(await req.json());
  const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId: ctx.workspace.id, provider: b.provider } } });
  if (!i) throw new HttpError(404, "Not connected");
  const cfg = { ...(i.config as object) } as Record<string, unknown>;
  const incoming = { ...(b.config ?? {}) } as Record<string, unknown>;
  if (typeof incoming.webhookUrl === "string" && incoming.webhookUrl && (i.provider === "discord" || i.provider === "gchat" || i.provider === "teams")) incoming.webhookUrl = validateHookUrl(i.provider, incoming.webhookUrl.trim());
  if (i.provider === "telegram" && typeof incoming.botToken === "string" && incoming.botToken.trim()) {
    if (!/^\d+:[\w-]{30,}$/.test(incoming.botToken.trim())) throw new HttpError(400, "That doesn't look like a Telegram bot token (from @BotFather)");
    await saveIntegration(ctx.workspace.id, "telegram", "COMMS", { accessToken: incoming.botToken.trim() }, {});
  }
  delete incoming.botToken;
  for (const [k, v] of Object.entries(incoming)) if (!SECRET_KEYS.includes(k)) cfg[k] = v;
  if (b.isDefault) {
    await db.integration.updateMany({ where: { workspaceId: ctx.workspace.id, kind: i.kind }, data: { isDefault: false } });
    if (i.kind === "PM")
      await db.workspace.update({ where: { id: ctx.workspace.id }, data: { settings: { ...parseSettings(ctx.workspace.settings), defaultPmProvider: i.provider } } });
  }
  await db.integration.update({ where: { id: i.id }, data: { config: cfg as never, ...(b.isDefault ? { isDefault: true } : {}) } });
  // (Re)register the provider webhook when the project/board changes so two-way sync works without manual setup.
  const adapterObj = pmAdapters[i.provider];
  let webhookNote: string | undefined;
  if (adapterObj?.registerWebhook && b.config && (b.config.defaultProject || b.config.boardId) && process.env.APP_URL && !process.env.APP_URL.includes("localhost")) {
    try {
      const fresh = await db.integration.findUniqueOrThrow({ where: { id: i.id } });
      const extra = await adapterObj.registerWebhook(await adapterCtx(fresh, getAdapter(i.provider)), `${process.env.APP_URL}/api/webhooks/${i.provider}/${i.id}?s=${(cfg as any).webhookSecret}`, cfg);
      if (extra) await db.integration.update({ where: { id: i.id }, data: { config: { ...cfg, ...extra } as never } });
    } catch (e) {
      webhookNote = `Saved, but webhook registration failed: ${(e as Error).message}`;
    }
  }
  for (const [userId, ext] of Object.entries(b.userMapping ?? {})) {
    const m = await db.membership.findFirst({ where: { workspaceId: ctx.workspace.id, userId } });
    if (m) await db.membership.update({ where: { id: m.id }, data: { externalIds: { ...(m.externalIds as object), [i.provider]: ext } } });
  }
  await audit(ctx.workspace.id, ctx.user.id, "integration.configured", "integration", i.provider);
  let synced = 0;
  if (i.kind === "PM" && cfg.defaultProject) synced = await backfillUnsynced(ctx.workspace.id).catch(() => 0);
  return { ok: true, note: webhookNote ?? (synced ? `Sending ${synced} existing task${synced === 1 ? "" : "s"} to ${i.provider}…` : undefined) };
});

export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const provider = new URL(req.url).searchParams.get("provider");
  if (!provider) throw new HttpError(400, "provider required");
  await db.integration.deleteMany({ where: { workspaceId: ctx.workspace.id, provider } });
  await audit(ctx.workspace.id, ctx.user.id, "integration.disconnected", "integration", provider);
  return { ok: true };
});

const enable = z.object({ provider: z.enum(["teams", "whatsapp", "discord", "gchat", "telegram"]) });

/** Non-OAuth integrations (Teams incoming webhook, WhatsApp via Twilio) are enabled with a plain toggle. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const { provider } = enable.parse(await req.json());
  if (!isEnabled(provider)) throw new HttpError(404, "Unknown provider");
  if (provider === "whatsapp" && ctx.workspace.plan === "FREE") throw new HttpError(402, "WhatsApp requires the Pro plan");
  await assertIntegrationQuota(ctx.workspace.id, ctx.workspace.plan, provider);
  await saveIntegration(ctx.workspace.id, provider, "COMMS", null, {});
  await audit(ctx.workspace.id, ctx.user.id, "integration.connected", "integration", provider);
  return { ok: true };
});
