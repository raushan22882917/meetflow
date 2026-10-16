import { timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { getAdapter } from "@/lib/integrations/registry";
import { adapterCtx } from "@/lib/integrations/store";
import { applyExternalStatus } from "@/lib/integrations/sync";
import { rateLimit } from "@/lib/ratelimit";

/** Inbound PM webhooks. URL: /api/webhooks/{provider}/{integrationId}?s={webhookSecret} */
export const POST = handler(async (req: Request, { params }: { params: { provider: string; integrationId: string } }) => {
  if (!rateLimit(`wh:${params.integrationId}`, 300, 60_000)) throw new HttpError(429, "Rate limited");
  const url = new URL(req.url);
  const i = await db.integration.findUnique({ where: { id: params.integrationId } });
  if (!i || i.provider !== params.provider) throw new HttpError(404, "Not found");
  const cfg = i.config as Record<string, any>;
  const given = Buffer.from(url.searchParams.get("s") ?? "");
  const want = Buffer.from(cfg.webhookSecret ?? "");
  if (!want.length || given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(401, "Bad secret");

  const adapter = getAdapter(i.provider);
  const body = await req.text();
  // Asana handshake: echo X-Hook-Secret and remember it to verify later signatures.
  const hook = req.headers.get("x-hook-secret");
  if (hook) {
    await db.integration.update({ where: { id: i.id }, data: { config: { ...cfg, hookSecret: hook } } });
    return new Response(null, { status: 200, headers: { "X-Hook-Secret": hook } });
  }
  // Monday handshake: echo the challenge.
  if (body.includes('"challenge"')) {
    const c = JSON.parse(body).challenge;
    if (c) return Response.json({ challenge: c });
  }
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
  const events = await adapter.handleWebhook({ headers, body, query: url.searchParams }, cfg);
  let changed = 0;
  for (const ev of events) {
    let status = ev.status;
    if (!status && !ev.deleted) {
      try {
        status = await adapter.getTaskStatus(await adapterCtx(i, adapter), ev.externalId);
      } catch (e) {
        console.warn("[webhook] status fetch failed", (e as Error).message);
      }
    }
    if (status && (await applyExternalStatus(i.provider, ev.externalId, status))) changed++;
  }
  return { ok: true, changed };
});

/** Trello verifies the callback URL with HEAD. */
export const HEAD = async () => new Response(null, { status: 200 });
