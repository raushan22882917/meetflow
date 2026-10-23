import { describe, expect, it } from "vitest";
import { decodeCustom, encodeCustom, paypalApi, paypalToken, planChangeFor } from "../src/lib/paypal";
import { defaultCurrency, money } from "../src/components/plan-cards";

describe("paypal subscription metadata", () => {
  it("round-trips workspace, plan and interval", () => {
    expect(decodeCustom(encodeCustom("ws_1", "BUSINESS", "year"))).toEqual({ workspaceId: "ws_1", plan: "BUSINESS", interval: "year" });
    expect(decodeCustom("")).toBeNull();
    expect(decodeCustom("ws|FREE|month")).toBeNull();
  });
  it("maps webhook events to plan changes", () => {
    const custom_id = encodeCustom("ws_1", "PRO", "month");
    expect(planChangeFor("BILLING.SUBSCRIPTION.ACTIVATED", { custom_id })).toEqual({ workspaceId: "ws_1", plan: "PRO", status: "active" });
    expect(planChangeFor("PAYMENT.SALE.COMPLETED", { custom_id })?.plan).toBe("PRO");
    expect(planChangeFor("BILLING.SUBSCRIPTION.CANCELLED", { custom_id })).toEqual({ workspaceId: "ws_1", plan: "FREE", status: "cancelled" });
    expect(planChangeFor("BILLING.SUBSCRIPTION.EXPIRED", { custom_id })?.plan).toBe("FREE");
    expect(planChangeFor("CHECKOUT.ORDER.APPROVED", { custom_id })).toBeNull();
    expect(planChangeFor("BILLING.SUBSCRIPTION.ACTIVATED", {})).toBeNull();
  });
});

describe("paypal api client", () => {
  it("signs in with basic auth, then calls the API with the bearer token", async () => {
    process.env.PAYPAL_CLIENT_ID = "id"; process.env.PAYPAL_CLIENT_SECRET = "secret"; process.env.PAYPAL_ENV = "sandbox";
    const calls: { url: string; init?: RequestInit }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return url.endsWith("/v1/oauth2/token") ? new Response(JSON.stringify({ access_token: "tok", expires_in: 3000 })) : new Response(JSON.stringify({ id: "I-123", links: [] }));
    }) as unknown as typeof fetch;
    expect(await paypalToken(f)).toBe("tok");
    const r = await paypalApi<{ id: string }>("/v1/billing/subscriptions", { json: { plan_id: "P-1" } }, f);
    expect(r.id).toBe("I-123");
    expect(calls[0].url).toBe("https://api-m.sandbox.paypal.com/v1/oauth2/token");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("id:secret").toString("base64")}`);
    expect((calls[1].init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(calls[1].init?.method).toBe("POST");
  });
  it("turns an error response into a readable error", async () => {
    const f = (async () => new Response("nope", { status: 422 })) as unknown as typeof fetch;
    await expect(paypalApi("/x", { method: "GET" }, f)).rejects.toThrow(/PayPal 422/);
  });
});

describe("currency", () => {
  it("rupees in India, dollars elsewhere", () => {
    expect(defaultCurrency("Asia/Kolkata")).toBe("INR");
    expect(defaultCurrency("Asia/Calcutta")).toBe("INR");
    expect(defaultCurrency("America/New_York")).toBe("USD");
    expect(money("USD", 36)).toBe("$36");
    expect(money("INR", 2999)).toBe("₹2,999");
  });
});

import { captureEvent, captureOrder, createOrder, extendPeriod, usdPrice } from "../src/lib/paypal";

describe("paypal period payments", () => {
  const d = (s: string) => new Date(`${s}T10:00:00Z`);
  it("extends from the end of a running plan, or from now when it has lapsed", () => {
    expect(extendPeriod(d("2026-11-10"), "month", d("2026-10-23")).toISOString().slice(0, 10)).toBe("2026-12-10");
    expect(extendPeriod(null, "month", d("2026-10-23")).toISOString().slice(0, 10)).toBe("2026-11-23");
    expect(extendPeriod(d("2026-09-01"), "year", d("2026-10-23")).toISOString().slice(0, 10)).toBe("2027-10-23");
    expect(extendPeriod(d("2026-01-31"), "month", d("2026-01-02")).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
  it("prices come from the plan table", () => {
    expect(usdPrice("PRO", "month")).toBe(12);
    expect(usdPrice("BUSINESS", "year")).toBe(360);
  });
  it("creates an order with the right amount and returns the approval link", async () => {
    process.env.PAYPAL_CLIENT_ID = "id"; process.env.PAYPAL_CLIENT_SECRET = "secret"; process.env.PAYPAL_ENV = "sandbox";
    let body: any;
    const f = (async (url: string, init?: RequestInit) => {
      if (url.endsWith("/oauth2/token")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3000 }));
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: "ORD1", links: [{ rel: "self", href: "x" }, { rel: "payer-action", href: "https://paypal.test/pay" }] }));
    }) as unknown as typeof fetch;
    const o = await createOrder({ workspaceId: "ws1", plan: "BUSINESS", interval: "month", returnUrl: "https://a/b", cancelUrl: "https://a/c" }, f);
    expect(o).toEqual({ id: "ORD1", url: "https://paypal.test/pay" });
    expect(body.purchase_units[0].amount).toEqual({ currency_code: "USD", value: "36.00" });
    expect(body.purchase_units[0].custom_id).toBe("ws1|BUSINESS|month");
  });
  it("captures an approved order once and reports who paid for what", async () => {
    const calls: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url.replace("https://api-m.sandbox.paypal.com", "")}`);
      if (url.endsWith("/oauth2/token")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3000 }));
      const done = { id: "ORD1", status: "COMPLETED", purchase_units: [{ custom_id: "ws1|PRO|year", payments: { captures: [{ id: "C1", status: "COMPLETED", amount: { value: "120.00", currency_code: "USD" } }] } }] };
      return new Response(JSON.stringify(url.endsWith("/capture") ? done : { id: "ORD1", status: "APPROVED", purchase_units: done.purchase_units }));
    }) as unknown as typeof fetch;
    const r = await captureOrder("ORD1", f);
    expect(r.paid).toBe(true);
    expect(r.custom).toEqual({ workspaceId: "ws1", plan: "PRO", interval: "year" });
    expect(calls.filter((c) => c.includes("/capture"))).toHaveLength(1);
  });
  it("maps the capture webhook to the order and workspace", () => {
    expect(captureEvent("PAYMENT.CAPTURE.COMPLETED", { custom_id: "ws1|PRO|month", supplementary_data: { related_ids: { order_id: "ORD1" } } })).toEqual({ workspaceId: "ws1", plan: "PRO", interval: "month", orderId: "ORD1" });
    expect(captureEvent("PAYMENT.CAPTURE.DENIED", { custom_id: "ws1|PRO|month" })).toBeNull();
  });
});
