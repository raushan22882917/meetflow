import type { Plan } from "@prisma/client";
import { PLANS } from "./plans";

/**
 * PayPal (USD). Live by default; set PAYPAL_ENV=sandbox (or PAYPAL_MODE=sandbox) to test against the sandbox.
 * Subscription plan ids (only for PAYPAL_MODE=subscription): PAYPAL_PLAN_PRO[_ANNUAL], PAYPAL_PLAN_BUSINESS[_ANNUAL].
 */
export const paypalSandbox = () => process.env.PAYPAL_ENV === "sandbox" || process.env.PAYPAL_MODE === "sandbox";
export const paypalBase = () => (paypalSandbox() ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com");
export const paypalConfigured = () => !!process.env.PAYPAL_CLIENT_ID && !!process.env.PAYPAL_CLIENT_SECRET;
export const paypalPlanId = (p: Exclude<Plan, "FREE">, interval: "month" | "year" = "month") => process.env[`PAYPAL_PLAN_${p}${interval === "year" ? "_ANNUAL" : ""}`];
/**
 * "order" (default): one payment per month or year, no auto-renew. It works for every merchant, including India-based accounts, which can't run PayPal subscriptions. "subscription": recurring billing plans.
 * PAYPAL_MODE=sandbox|live is also accepted (it picks the environment and keeps order mode).
 */
export const paypalMode = (): "order" | "subscription" => (process.env.PAYPAL_MODE === "subscription" ? "subscription" : "order");
export const paypalReady = () => paypalConfigured() && (paypalMode() === "order" || (!!paypalPlanId("PRO") && !!paypalPlanId("BUSINESS")));

export const usdPrice = (plan: Exclude<Plan, "FREE">, interval: "month" | "year") => (interval === "year" ? PLANS[plan].usdYear : PLANS[plan].usd);

/** New end date when a period is paid for: counted from the current end if the plan is still running, else from now. */
export function extendPeriod(currentEnd: Date | null, interval: "month" | "year", now = new Date()): Date {
  const base = currentEnd && currentEnd.getTime() > now.getTime() ? new Date(currentEnd) : new Date(now);
  if (interval === "year") base.setUTCFullYear(base.getUTCFullYear() + 1);
  else {
    const day = base.getUTCDate();
    base.setUTCDate(1);
    base.setUTCMonth(base.getUTCMonth() + 1);
    base.setUTCDate(Math.min(day, new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate())); // Jan 31 + 1 month = Feb 28
  }
  return base;
}

export async function createOrder(o: { workspaceId: string; plan: Exclude<Plan, "FREE">; interval: "month" | "year"; returnUrl: string; cancelUrl: string }, f: F = fetch) {
  const label = `Notemaker ${PLANS[o.plan].name} (${o.interval === "year" ? "1 year" : "1 month"})`;
  const r = await paypalApi<{ id: string; links: { rel: string; href: string }[] }>("/v2/checkout/orders", {
    headers: { "PayPal-Request-Id": `nm-${o.workspaceId}-${Date.now()}` },
    json: {
      intent: "CAPTURE",
      purchase_units: [{ custom_id: encodeCustom(o.workspaceId, o.plan, o.interval), description: label, amount: { currency_code: "USD", value: usdPrice(o.plan, o.interval).toFixed(2) } }],
      payment_source: { paypal: { experience_context: { brand_name: "Notemaker", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING", return_url: o.returnUrl, cancel_url: o.cancelUrl } } },
    },
  }, f);
  const url = r.links.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!url) throw new Error("PayPal did not return a payment link");
  return { id: r.id, url };
}

type Order = { id: string; status: string; purchase_units?: { custom_id?: string; payments?: { captures?: { id: string; status: string; amount?: { value: string; currency_code: string } }[] } }[] };

/** After the buyer approves: capture the money (once), then report whether the payment really completed and for which workspace and plan. */
export async function captureOrder(orderId: string, f: F = fetch) {
  let order = await paypalApi<Order>(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, {}, f);
  if (order.status === "APPROVED") order = await paypalApi<Order>(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, { json: {}, headers: { "PayPal-Request-Id": `capture-${orderId}` } }, f);
  const unit = order.purchase_units?.[0];
  const cap = unit?.payments?.captures?.[0];
  const custom = decodeCustom(unit?.custom_id);
  const paid = order.status === "COMPLETED" && cap?.status === "COMPLETED" && !!custom && amountMatches(cap.amount, custom.plan, custom.interval);
  return { paid, custom, orderId: order.id, amount: cap?.amount };
}

type F = typeof fetch;
let cached: { token: string; exp: number; key: string } | null = null;

export async function paypalToken(f: F = fetch): Promise<string> {
  const key = `${paypalBase()}|${process.env.PAYPAL_CLIENT_ID}`; // a sandbox token is useless against live, and vice versa
  if (cached && cached.key === key && cached.exp > Date.now() + 60_000) return cached.token;
  const r = await f(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error(`PayPal sign-in failed (${r.status}). Check the client id and secret.`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000, key };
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

/** The money that arrived is the plan's USD price (we set it when creating the order; this guards against a tampered or mismatched order). */
export function amountMatches(amount: { value?: string; currency_code?: string } | undefined, plan: Plan, interval: "month" | "year") {
  if (plan === "FREE" || !amount || amount.currency_code !== "USD") return false;
  return Math.abs(Number(amount.value) - usdPrice(plan, interval)) < 0.005;
}

/** Webhook for a captured order payment (the return page normally handles it first; this covers a buyer who closes the tab). */
export function captureEvent(eventType: string, resource: { custom_id?: string; amount?: { value?: string; currency_code?: string }; supplementary_data?: { related_ids?: { order_id?: string } } }) {
  const c = decodeCustom(resource.custom_id);
  const orderId = resource.supplementary_data?.related_ids?.order_id;
  if (eventType !== "PAYMENT.CAPTURE.COMPLETED" || !c || !orderId) return null;
  if (resource.amount && !amountMatches(resource.amount, c.plan, c.interval)) return null;
  return { ...c, orderId };
}

/** Money going back (refund or chargeback) for one of our orders: the workspace to flag. Plans are not changed automatically; an admin decides. */
export function refundEvent(eventType: string, resource: { custom_id?: string; amount?: { value?: string; currency_code?: string } }) {
  if (eventType !== "PAYMENT.CAPTURE.REFUNDED" && eventType !== "PAYMENT.CAPTURE.REVERSED") return null;
  const c = decodeCustom(resource.custom_id);
  return c ? { ...c, kind: eventType === "PAYMENT.CAPTURE.REVERSED" ? "reversed" : "refunded", amount: resource.amount ?? null } : null;
}

/** What a PayPal subscription webhook means for the workspace's plan. null = nothing to do. */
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
