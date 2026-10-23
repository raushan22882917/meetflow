import type { Plan } from "@prisma/client";

/** PayPal Subscriptions (USD). Live by default; set PAYPAL_ENV=sandbox to test. Plan ids: PAYPAL_PLAN_PRO[_ANNUAL], PAYPAL_PLAN_BUSINESS[_ANNUAL]. */
export const paypalBase = () => (process.env.PAYPAL_ENV === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com");
export const paypalConfigured = () => !!process.env.PAYPAL_CLIENT_ID && !!process.env.PAYPAL_CLIENT_SECRET;
export const paypalPlanId = (p: Exclude<Plan, "FREE">, interval: "month" | "year" = "month") => process.env[`PAYPAL_PLAN_${p}${interval === "year" ? "_ANNUAL" : ""}`];
export const paypalReady = () => paypalConfigured() && !!paypalPlanId("PRO") && !!paypalPlanId("BUSINESS");

type F = typeof fetch;
let cached: { token: string; exp: number } | null = null;

export async function paypalToken(f: F = fetch): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const r = await f(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error(`PayPal sign-in failed (${r.status}). Check the client id and secret.`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export async function paypalApi<T = any>(path: string, init: { method?: string; json?: unknown; headers?: Record<string, string> } = {}, f: F = fetch): Promise<T> {
  const r = await f(`${paypalBase()}${path}`, {
    method: init.method ?? (init.json ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${await paypalToken(f)}`, "Content-Type": "application/json", Accept: "application/json", ...init.headers },
    body: init.json ? JSON.stringify(init.json) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`PayPal ${r.status}: ${text.slice(0, 240)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

/** Subscription metadata we put in `custom_id` so a webhook or the return page can find the workspace and plan. */
export const encodeCustom = (workspaceId: string, plan: Plan, interval: "month" | "year") => `${workspaceId}|${plan}|${interval}`;
export function decodeCustom(v?: string | null): { workspaceId: string; plan: Plan; interval: "month" | "year" } | null {
  const [workspaceId, plan, interval] = (v ?? "").split("|");
  if (!workspaceId || (plan !== "PRO" && plan !== "BUSINESS")) return null;
  return { workspaceId, plan, interval: interval === "year" ? "year" : "month" };
}

/** What a PayPal webhook means for the workspace's plan. null = nothing to do. */
export function planChangeFor(eventType: string, resource: { custom_id?: string; status?: string }): { workspaceId: string; plan: Plan; status: string } | null {
  const c = decodeCustom(resource.custom_id);
  if (!c) return null;
  if (eventType === "BILLING.SUBSCRIPTION.ACTIVATED" || eventType === "BILLING.SUBSCRIPTION.RE-ACTIVATED" || eventType === "PAYMENT.SALE.COMPLETED") return { workspaceId: c.workspaceId, plan: c.plan, status: "active" };
  if (["BILLING.SUBSCRIPTION.CANCELLED", "BILLING.SUBSCRIPTION.SUSPENDED", "BILLING.SUBSCRIPTION.EXPIRED"].includes(eventType)) return { workspaceId: c.workspaceId, plan: "FREE", status: eventType.split(".").pop()!.toLowerCase() };
  return null;
}

export async function verifyPaypalWebhook(raw: string, h: Headers, f: F = fetch): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) return false;
  const get = (k: string) => h.get(k) ?? "";
  try {
    const r = await paypalApi<{ verification_status: string }>("/v1/notifications/verify-webhook-signature", {
      json: { auth_algo: get("paypal-auth-algo"), cert_url: get("paypal-cert-url"), transmission_id: get("paypal-transmission-id"), transmission_sig: get("paypal-transmission-sig"), transmission_time: get("paypal-transmission-time"), webhook_id: webhookId, webhook_event: JSON.parse(raw) },
    }, f);
    return r.verification_status === "SUCCESS";
  } catch { return false; }
}
