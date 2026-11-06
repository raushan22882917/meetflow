import { describe, expect, it, vi } from "vitest";
import { createHmac } from "crypto";
import { jira } from "@/lib/integrations/adapters/jira";
import { notion } from "@/lib/integrations/adapters/notion";
import { encrypt, decrypt } from "@/lib/crypto";
import type { AdapterCtx } from "@/lib/integrations/types";

type Call = { url: string; init: RequestInit };
function mockFetch(responses: unknown[]) {
  const calls: Call[] = [];
  const f = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const body = responses.shift() ?? {};
    return new Response(JSON.stringify(body), { status: 200 });
  });
  return { f: f as unknown as typeof fetch, calls };
}
const ctx = (f: typeof fetch, config: Record<string, any> = {}): AdapterCtx => ({ tokens: { accessToken: "tok" }, config, fetch: f });
const body = (c: Call) => JSON.parse(c.init.body as string);

describe("crypto", () => {
  it("round-trips and detects tampering", () => {
    const e = encrypt("secret");
    expect(e).not.toContain("secret");
    expect(decrypt(e)).toBe("secret");
    expect(() => decrypt(e.slice(0, -2) + "xx")).toThrow();
  });
});

describe("jira adapter", () => {
  const config = { cloudId: "cloud1", siteUrl: "https://acme.atlassian.net", defaultProject: "OPS" };
  it("creates an issue with assignee, priority, due date", async () => {
    const { f, calls } = mockFetch([{ key: "OPS-7" }]);
    const r = await jira.createTask(ctx(f, config), { title: "Fix it", priority: "HIGH", ownerExternalId: "acc1", due: new Date("2026-10-16T17:00:00Z"), description: "details" });
    expect(r).toEqual({ externalId: "OPS-7", url: "https://acme.atlassian.net/browse/OPS-7" });
    expect(calls[0].url).toBe("https://api.atlassian.com/ex/jira/cloud1/rest/api/3/issue");
    const fields = body(calls[0]).fields;
    expect(fields).toMatchObject({ project: { key: "OPS" }, summary: "Fix it", priority: { name: "High" }, assignee: { accountId: "acc1" }, duedate: "2026-10-16" });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });
  it("throws without a project", async () => {
    await expect(jira.createTask(ctx(mockFetch([]).f, { cloudId: "c" }), { title: "x", priority: "LOW" })).rejects.toThrow(/project/i);
  });
  it("transitions to done via status category", async () => {
    const { f, calls } = mockFetch([{ transitions: [{ id: "11", to: { statusCategory: { key: "new" } } }, { id: "31", to: { statusCategory: { key: "done" } } }] }, {}]);
    await jira.updateTask(ctx(f, config), "OPS-7", { status: "DONE" });
    expect(body(calls[1])).toEqual({ transition: { id: "31" } });
  });
  it("maps status categories from getTaskStatus and webhooks", async () => {
    const { f } = mockFetch([{ fields: { status: { statusCategory: { key: "indeterminate" } } } }]);
    expect(await jira.getTaskStatus(ctx(f, config), "OPS-7")).toBe("IN_PROGRESS");
    const ev = await jira.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ webhookEvent: "jira:issue_updated", issue: { key: "OPS-7", fields: { status: { statusCategory: { key: "done" } } } } }) }, {});
    expect(ev).toEqual([{ externalId: "OPS-7", status: "DONE" }]);
  });
  it("exchanges the OAuth code and picks the first cloud site", async () => {
    const { f } = mockFetch([{ access_token: "a", refresh_token: "r", expires_in: 3600 }, [{ id: "cloud9", url: "https://x.atlassian.net", name: "X" }]]);
    const r = await jira.exchangeCode(new URLSearchParams({ code: "c" }), "http://cb", f);
    expect(r.tokens.refreshToken).toBe("r");
    expect(r.config).toMatchObject({ cloudId: "cloud9" });
  });
});

describe("notion adapter", () => {
  const config = { defaultProject: "db1" };
  it("creates a database row with mapped properties", async () => {
    const schema = { properties: { Name: { type: "title" }, Status: { type: "status" }, Owner: { type: "people" }, Deadline: { type: "date" }, Priority: { type: "select" } } };
    const { f, calls } = mockFetch([schema, { id: "page1", url: "https://notion.so/page1" }]);
    const r = await notion.createTask(ctx(f, { ...config, fieldMapping: { due: "Deadline" } }), { title: "Write docs", priority: "MEDIUM", ownerExternalId: "nu1", due: new Date("2026-10-16T00:00:00Z") });
    expect(r.externalId).toBe("page1");
    const b = body(calls[1]);
    expect(b.parent).toEqual({ database_id: "db1" });
    expect(b.properties.Name.title[0].text.content).toBe("Write docs");
    expect(b.properties.Deadline.date.start).toBe("2026-10-16");
    expect(b.properties.Owner.people[0].id).toBe("nu1");
    expect(b.properties.Status.status.name).toBe("Not started");
    expect(b.properties.Priority.select.name).toBe("Medium");
    expect((calls[0].init.headers as Record<string, string>)["Notion-Version"]).toBeTruthy();
  });
  it("only sends columns the database has and keeps the rest in the page body", async () => {
    const { f, calls } = mockFetch([{ properties: { Task: { type: "title" } } }, { id: "p2", url: "u" }]);
    await notion.createTask(ctx(f, config), { title: "Call Rajesh", priority: "HIGH", ownerExternalId: "nu1", ownerEmail: "r@x.com", due: new Date("2026-10-16T00:00:00Z"), description: "details" });
    const b = body(calls[1]);
    expect(Object.keys(b.properties)).toEqual(["Task"]);
    expect(b.properties.Task.title[0].text.content).toBe("Call Rajesh");
    const text = b.children[0].paragraph.rich_text[0].text.content;
    expect(text).toContain("Owner: r@x.com");
    expect(text).toContain("Due: 2026-10-16");
    expect(text).toContain("Priority: High");
    expect(text).toContain("details");
  });
  it("falls back to sending every field when the schema cannot be read", async () => {
    const calls: string[] = [];
    const f = vi.fn(async (url: string) => { calls.push(url); return url.includes("/databases/") ? new Response("nope", { status: 404 }) : new Response(JSON.stringify({ id: "p3", url: "u" }), { status: 200 }); }) as unknown as typeof fetch;
    await notion.createTask(ctx(f, config), { title: "x", priority: "LOW" });
    expect(calls.some((u) => u.includes("/pages"))).toBe(true);
  });
  it("skips status updates when the page has no status column", async () => {
    const { f, calls } = mockFetch([{ properties: { Name: { type: "title" } } }]);
    await notion.updateTask(ctx(f, config), "pg", { status: "DONE" });
    expect(calls.length).toBe(1);
  });
  it("reads status from status or select properties", async () => {
    expect(await notion.getTaskStatus(ctx(mockFetch([{ properties: { Status: { status: { name: "Done" } } } }]).f), "p")).toBe("DONE");
    expect(await notion.getTaskStatus(ctx(mockFetch([{ properties: { Status: { select: { name: "In progress" } } } }]).f), "p")).toBe("IN_PROGRESS");
  });
  it("verifies webhook signatures", async () => {
    const raw = JSON.stringify({ entity: { id: "p1" } });
    const sig = "sha256=" + createHmac("sha256", "tok").update(raw).digest("hex");
    expect(await notion.handleWebhook({ headers: { "x-notion-signature": sig }, query: new URLSearchParams(), body: raw }, { webhookToken: "tok" })).toEqual([{ externalId: "p1" }]);
    await expect(notion.handleWebhook({ headers: { "x-notion-signature": "sha256=" + "0".repeat(64) }, query: new URLSearchParams(), body: raw }, { webhookToken: "tok" })).rejects.toThrow();
  });
});
