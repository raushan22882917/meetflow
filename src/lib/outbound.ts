import { createHmac, randomBytes } from "crypto";
import { db } from "./db";
import { toTask } from "./service";
import { getMeeting } from "./service";
import { HttpError } from "./rbac";

export const EVENT_NAMES = ["meeting.processed", "task.created", "task.updated", "task.completed"] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export const newSecret = () => `whsec_${randomBytes(24).toString("base64url")}`;

/** `X-Webhook-Signature: t=<unix>,v1=<hex>` where v1 = HMAC-SHA256(secret, `${t}.${body}`). */
export function sign(secret: string, body: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$|.*\.internal$|.*\.local$)/i;

/** SSRF guard: https only (http allowed for localhost in dev), no private/link-local hosts in production. */
export function assertSafeWebhookUrl(raw: string) {
  let u: URL;
  try { u = new URL(raw); } catch { throw new HttpError(400, "Invalid URL"); }
  const dev = process.env.NODE_ENV !== "production";
  if (u.protocol !== "https:" && !(dev && u.protocol === "http:")) throw new HttpError(400, "Webhook URL must use https");
  if (!dev && PRIVATE.test(u.hostname)) throw new HttpError(400, "Webhook URL must be publicly reachable");
  if (u.username || u.password) throw new HttpError(400, "Credentials in URL are not allowed");
  return u.toString();
}

async function payloadFor(workspaceId: string, event: EventName, ids: { taskId?: string; meetingId?: string }) {
  const c = { workspaceId, plan: "FREE", keyId: "webhook", scopes: ["read"], actorId: null } as const;
  if (ids.taskId) {
    const t = await db.task.findFirst({ where: { id: ids.taskId, workspaceId }, include: { owner: { select: { id: true, name: true, email: true } }, links: true } });
    return t ? { task: toTask(t) } : null;
  }
  if (ids.meetingId) {
    const m = await getMeeting({ ...c, scopes: [...c.scopes] }, ids.meetingId).catch(() => null);
    return m ? { meeting: m } : null;
  }
  return null;
}

async function deliver(ep: { id: string; url: string; secret: string; failures: number }, body: string) {
  let status = 0;
  for (let attempt = 0; attempt < 3 && !(status >= 200 && status < 300); attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, attempt * 2000));
    try {
      const res = await fetch(ep.url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "Promisely-Webhooks/1", "x-webhook-signature": sign(ep.secret, body) },
        body, redirect: "manual", signal: AbortSignal.timeout(8000),
      });
      status = res.status;
    } catch { status = 0; }
  }
  const ok = status >= 200 && status < 300;
  const failures = ok ? 0 : ep.failures + 1;
  await db.webhookEndpoint.update({ where: { id: ep.id }, data: { lastStatus: status || null, lastAt: new Date(), failures, ...(failures >= 20 ? { active: false } : {}) } });
  return ok;
}

/** Deliver one event to every active subscribed endpoint in the workspace. */
export async function emitEvent(workspaceId: string, event: EventName, ids: { taskId?: string; meetingId?: string }) {
  const endpoints = await db.webhookEndpoint.findMany({ where: { workspaceId, active: true, events: { has: event } } });
  if (!endpoints.length) return { delivered: 0 };
  const data = await payloadFor(workspaceId, event, ids);
  if (!data) return { delivered: 0 };
  const body = JSON.stringify({ id: `evt_${randomBytes(9).toString("base64url")}`, type: event, created: new Date().toISOString(), data });
  const results = await Promise.all(endpoints.map((e) => deliver(e, body)));
  return { delivered: results.filter(Boolean).length, failed: results.filter((r) => !r).length };
}

export async function sendTestEvent(endpointId: string, workspaceId: string) {
  const ep = await db.webhookEndpoint.findFirst({ where: { id: endpointId, workspaceId } });
  if (!ep) throw new HttpError(404, "Not found");
  const body = JSON.stringify({ id: "evt_test", type: "ping", created: new Date().toISOString(), data: { message: "Hello from Promisely" } });
  return { ok: await deliver(ep, body) };
}
