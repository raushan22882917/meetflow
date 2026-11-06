import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-ins for the tables the PayPal flow touches.
const mem = vi.hoisted(() => ({
  events: new Set<string>(),
  workspaces: new Map<string, { plan: string }>(),
  subs: new Map<string, any>(),
  audits: [] as { action: string; meta: unknown }[],
  failNextUpdate: false,
}));
const dup = () => Object.assign(new Error("Unique constraint failed"), { code: "P2002" });

vi.mock("@/lib/db", () => ({
  db: {
    paymentEvent: {
      create: async ({ data }: any) => { if (mem.events.has(data.id)) throw dup(); mem.events.add(data.id); return data; },
      delete: async ({ where }: any) => { mem.events.delete(where.id); },
    },
    workspace: {
      findUnique: async ({ where }: any) => (mem.workspaces.has(where.id) ? { id: where.id, ...mem.workspaces.get(where.id) } : null),
      update: async ({ where, data }: any) => {
        if (mem.failNextUpdate) { mem.failNextUpdate = false; throw new Error("db down"); }
        if (!mem.workspaces.has(where.id)) throw new Error("not found");
        Object.assign(mem.workspaces.get(where.id)!, data);
      },
    },
    subscription: {
      findUnique: async ({ where }: any) => mem.subs.get(where.workspaceId) ?? null,
      upsert: async ({ where, update, create }: any) => { mem.subs.set(where.workspaceId, mem.subs.has(where.workspaceId) ? { ...mem.subs.get(where.workspaceId), ...update } : create); },
    },
  },
}));
vi.mock("@/lib/audit", () => ({ audit: async (_ws: string, _a: unknown, action: string, _e: string, _id: string, meta?: unknown) => { mem.audits.push({ action, meta }); } }));
vi.mock("@/lib/notify-inbox", () => ({ notifyUser: async () => {} }));

// PayPal's API: token + verify-webhook-signature. `verified` decides the signature check's answer.
let verified = "SUCCESS";
const verifyBodies: any[] = [];
vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
  if (url.endsWith("/v1/oauth2/token")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3000 }));
  if (url.endsWith("/v1/notifications/verify-webhook-signature")) { verifyBodies.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify({ verification_status: verified })); }
  return new Response("unexpected", { status: 500 });
});

const { POST } = await import("../src/app/api/webhooks/paypal/route");

const capture = (over: Record<string, unknown> = {}) => ({
  id: "WH-1", event_type: "PAYMENT.CAPTURE.COMPLETED",
  resource: { id: "CAP-1", status: "COMPLETED", custom_id: "ws1|PRO|month", amount: { value: "12.00", currency_code: "USD" }, supplementary_data: { related_ids: { order_id: "ORD-1" } } },
  ...over,
});
const send = (body: unknown) => POST(new Request("https://app.test/api/webhooks/paypal", {
  method: "POST", body: JSON.stringify(body),
  headers: { "paypal-auth-algo": "SHA256withRSA", "paypal-cert-url": "https://api.sandbox.paypal.com/cert", "paypal-transmission-id": "t1", "paypal-transmission-sig": "sig", "paypal-transmission-time": "2026-11-06T00:00:00Z" },
}));

beforeEach(() => {
  process.env.PAYPAL_CLIENT_ID = "id"; process.env.PAYPAL_CLIENT_SECRET = "secret"; process.env.PAYPAL_ENV = "sandbox"; process.env.PAYPAL_WEBHOOK_ID = "WH-ID";
  mem.events.clear(); mem.subs.clear(); mem.audits.length = 0; mem.failNextUpdate = false;
  mem.workspaces.clear(); mem.workspaces.set("ws1", { plan: "FREE" });
  verified = "SUCCESS"; verifyBodies.length = 0;
});

describe("paypal webhook", () => {
  it("verifies the signature with PayPal using the configured webhook id and the delivery headers", async () => {
    expect((await send(capture())).status).toBe(200);
    expect(verifyBodies[0]).toMatchObject({ webhook_id: "WH-ID", transmission_id: "t1", transmission_sig: "sig", auth_algo: "SHA256withRSA", webhook_event: { id: "WH-1" } });
  });

  it("rejects a delivery PayPal doesn't vouch for, and everything when no webhook id is set", async () => {
    verified = "FAILURE";
    expect((await send(capture())).status).toBe(400);
    verified = "SUCCESS"; delete process.env.PAYPAL_WEBHOOK_ID;
    expect((await send(capture())).status).toBe(400);
    expect(mem.workspaces.get("ws1")!.plan).toBe("FREE");
  });

  it("upgrades the workspace on a completed capture", async () => {
    await send(capture());
    expect(mem.workspaces.get("ws1")!.plan).toBe("PRO");
    expect(mem.subs.get("ws1")).toMatchObject({ provider: "paypal", subscriptionId: "ORD-1", status: "active", plan: "PRO" });
    expect(mem.subs.get("ws1").currentPeriodEnd).toBeInstanceOf(Date);
  });

  it("applies a replayed event once (same event id)", async () => {
    await send(capture());
    const end = mem.subs.get("ws1").currentPeriodEnd.getTime();
    const r = await send(capture());
    expect(await r.json()).toEqual({ ok: true, duplicate: true });
    expect(mem.subs.get("ws1").currentPeriodEnd.getTime()).toBe(end);
  });

  it("applies one order once even under a different event id (return page + webhook)", async () => {
    await send(capture());
    const end = mem.subs.get("ws1").currentPeriodEnd.getTime();
    await send(capture({ id: "WH-2" }));
    expect(mem.subs.get("ws1").currentPeriodEnd.getTime()).toBe(end);
    expect(mem.audits.filter((a) => a.action === "billing.paypal_paid")).toHaveLength(1);
  });

  it("ignores a capture whose amount isn't the plan price", async () => {
    await send(capture({ resource: { ...capture().resource, amount: { value: "1.00", currency_code: "USD" } } }));
    expect(mem.workspaces.get("ws1")!.plan).toBe("FREE");
  });

  it("answers 200 for a workspace that no longer exists, so PayPal stops retrying", async () => {
    mem.workspaces.clear();
    expect((await send(capture())).status).toBe(200);
  });

  it("returns 500 and forgets the event when applying fails, so PayPal's retry works", async () => {
    mem.failNextUpdate = true;
    expect((await send(capture())).status).toBe(500);
    expect(mem.events.size).toBe(0);
    expect((await send(capture())).status).toBe(200);
    expect(mem.workspaces.get("ws1")!.plan).toBe("PRO");
  });

  it("logs refunds and chargebacks without changing the plan", async () => {
    await send(capture());
    await send({ id: "WH-R", event_type: "PAYMENT.CAPTURE.REFUNDED", resource: { id: "REF-1", custom_id: "ws1|PRO|month", amount: { value: "12.00", currency_code: "USD" } } });
    expect(mem.audits.some((a) => a.action === "billing.paypal_refunded")).toBe(true);
    expect(mem.workspaces.get("ws1")!.plan).toBe("PRO");
  });
});

describe("paypal helpers", async () => {
  const { amountMatches, captureOrder, paypalBase, refundEvent } = await import("../src/lib/paypal");
  it("PAYPAL_MODE=sandbox picks the sandbox host too", () => {
    delete process.env.PAYPAL_ENV; process.env.PAYPAL_MODE = "sandbox";
    expect(paypalBase()).toBe("https://api-m.sandbox.paypal.com");
    process.env.PAYPAL_MODE = "live";
    expect(paypalBase()).toBe("https://api-m.paypal.com");
    delete process.env.PAYPAL_MODE;
  });
  it("amount must be the plan's USD price", () => {
    expect(amountMatches({ value: "120.00", currency_code: "USD" }, "PRO", "year")).toBe(true);
    expect(amountMatches({ value: "12.00", currency_code: "USD" }, "PRO", "year")).toBe(false);
    expect(amountMatches({ value: "120.00", currency_code: "EUR" }, "PRO", "year")).toBe(false);
    expect(amountMatches(undefined, "PRO", "year")).toBe(false);
  });
  it("a captured order for the wrong amount is not reported as paid", async () => {
    const f = (async (url: string) => url.endsWith("/oauth2/token")
      ? new Response(JSON.stringify({ access_token: "tok", expires_in: 3000 }))
      : new Response(JSON.stringify({ id: "O", status: "COMPLETED", purchase_units: [{ custom_id: "ws1|BUSINESS|month", payments: { captures: [{ id: "C", status: "COMPLETED", amount: { value: "12.00", currency_code: "USD" } }] } }] }))) as unknown as typeof fetch;
    expect((await captureOrder("O", f)).paid).toBe(false);
  });
  it("refund events name the workspace", () => {
    expect(refundEvent("PAYMENT.CAPTURE.REVERSED", { custom_id: "ws1|PRO|month" })).toMatchObject({ workspaceId: "ws1", kind: "reversed" });
    expect(refundEvent("PAYMENT.CAPTURE.COMPLETED", { custom_id: "ws1|PRO|month" })).toBeNull();
  });
});
