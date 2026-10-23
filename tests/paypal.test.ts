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
