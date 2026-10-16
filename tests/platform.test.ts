import { describe, expect, it } from "vitest";
import { createHmac } from "crypto";
import { generateKey, bearer } from "@/lib/apikey";
import { assertSafeWebhookUrl, sign } from "@/lib/outbound";
import { ENDPOINTS, openApi } from "@/lib/api-docs";
import { TOOLS, handleRpc, toolList } from "@/lib/mcp";
import { taskCreateSchema, taskListSchema, taskUpdateSchema } from "@/lib/service";
import type { KeyCtx } from "@/lib/apikey";

const readOnly: KeyCtx = { workspaceId: "w", plan: "PRO", keyId: "k", scopes: ["read"], actorId: null };

describe("api keys", () => {
  it("generates prefixed, unique, hashed keys", () => {
    const a = generateKey(), b = generateKey();
    expect(a.key).toMatch(/^af_[A-Za-z0-9_-]{43}$/);
    expect(a.key.startsWith(a.prefix)).toBe(true);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.key);
    expect(a.key).not.toBe(b.key);
  });
  it("reads bearer or x-api-key", () => {
    expect(bearer(new Request("http://x", { headers: { authorization: "Bearer af_abc" } }))).toBe("af_abc");
    expect(bearer(new Request("http://x", { headers: { "x-api-key": "af_def" } }))).toBe("af_def");
    expect(bearer(new Request("http://x"))).toBeNull();
  });
});

describe("outbound webhooks", () => {
  it("signs as t=…,v1=HMAC(secret, t.body)", () => {
    const sig = sign("whsec_x", '{"a":1}', 1700000000);
    expect(sig).toBe(`t=1700000000,v1=${createHmac("sha256", "whsec_x").update('1700000000.{"a":1}').digest("hex")}`);
  });
  it("rejects unsafe URLs in production", () => {
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      expect(() => assertSafeWebhookUrl("http://example.com/h")).toThrow(/https/);
      for (const u of ["https://localhost/h", "https://127.0.0.1/h", "https://169.254.169.254/latest", "https://10.0.0.5/h", "https://192.168.1.2/h", "https://db.internal/h", "https://user:pw@example.com/h"]) expect(() => assertSafeWebhookUrl(u)).toThrow();
      expect(assertSafeWebhookUrl("https://hooks.example.com/af")).toBe("https://hooks.example.com/af");
    } finally { (process.env as Record<string, string>).NODE_ENV = prev!; }
  });
});

describe("request validation", () => {
  it("task create defaults and bounds", () => {
    expect(taskCreateSchema.parse({ title: "x" })).toMatchObject({ priority: "MEDIUM", status: "TODO" });
    expect(() => taskCreateSchema.parse({ title: "" })).toThrow();
    expect(() => taskCreateSchema.parse({ title: "x", status: "DONE" })).toThrow();
    expect(() => taskCreateSchema.parse({ title: "x", due_date: "someday" })).toThrow();
    expect(taskCreateSchema.parse({ title: "x", due_date: "2026-11-02" }).due_date).toBe("2026-11-02");
  });
  it("list limit is clamped by validation", () => {
    expect(taskListSchema.parse({}).limit).toBe(25);
    expect(() => taskListSchema.parse({ limit: "1000" })).toThrow();
    expect(taskListSchema.parse({ overdue: "true", limit: "5" })).toMatchObject({ overdue: true, limit: 5 });
  });
  it("update accepts nulls to clear fields", () => {
    expect(taskUpdateSchema.parse({ owner_email: null, due_date: null })).toEqual({ owner_email: null, due_date: null });
  });
});

describe("openapi", () => {
  const spec = openApi("https://app.test") as any;
  it("documents every endpoint with auth and bodies", () => {
    expect(spec.servers[0].url).toBe("https://app.test/api/v1");
    for (const e of ENDPOINTS) {
      const op = spec.paths[e.path][e.method.toLowerCase()];
      expect(op, `${e.method} ${e.path}`).toBeTruthy();
      expect(op.security).toEqual([{ bearer: [] }]);
      if (e.body) expect(op.requestBody.content["application/json"].schema.type).toBe("object");
    }
    expect(spec.paths["/tasks"].get.parameters.map((p: any) => p.name)).toEqual(expect.arrayContaining(["status", "overdue", "limit", "cursor"]));
    expect(spec.paths["/tasks/{id}"].get.parameters[0].name).toBe("id");
  });
});

describe("mcp", () => {
  const call = (name: string, args: unknown, c = readOnly) => handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, c) as Promise<any>;
  it("initializes and negotiates protocol version", async () => {
    const r: any = await handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, readOnly);
    expect(r.result.protocolVersion).toBe("2025-03-26");
    expect(r.result.serverInfo.name).toBe("promisely");
    expect(r.result.capabilities.tools).toBeTruthy();
    expect(((await handleRpc({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999" } }, readOnly)) as any).result.protocolVersion).toBe("2025-06-18");
  });
  it("lists unique tools with JSON schemas", async () => {
    const r: any = await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }, readOnly);
    const names = r.result.tools.map((t: any) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining(["list_tasks", "create_task", "complete_task", "add_meeting_from_transcript", "get_workspace_summary"]));
    for (const t of toolList()) { expect(t.description.length).toBeGreaterThan(20); expect((t.inputSchema as any).type).toBe("object"); expect((t.inputSchema as any).$schema).toBeUndefined(); }
    expect(TOOLS.length).toBe(names.length);
  });
  it("notifications get no response; ping works; unknown method errors", async () => {
    expect(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, readOnly)).toBeNull();
    expect(((await handleRpc({ jsonrpc: "2.0", id: 3, method: "ping" }, readOnly)) as any).result).toEqual({});
    expect(((await handleRpc({ jsonrpc: "2.0", id: 4, method: "nope" }, readOnly)) as any).error.code).toBe(-32601);
    expect(((await handleRpc({ id: 5 } as never, readOnly)) as any).error.code).toBe(-32600);
  });
  it("blocks write tools for read-only keys and validates arguments", async () => {
    const w = await call("create_task", { title: "x" });
    expect(w.result.isError).toBe(true);
    expect(w.result.content[0].text).toMatch(/read-only/);
    const bad = await call("list_tasks", { limit: 9999 });
    expect(bad.result.isError).toBe(true);
    expect(bad.result.content[0].text).toMatch(/Invalid arguments/);
    expect((await call("nope", {})).error.code).toBe(-32602);
  });
});
