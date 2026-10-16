import { describe, expect, it, vi } from "vitest";
import { asana } from "@/lib/integrations/adapters/asana";
import { trello } from "@/lib/integrations/adapters/trello";
import { clickup } from "@/lib/integrations/adapters/clickup";
import { linear } from "@/lib/integrations/adapters/linear";
import { monday } from "@/lib/integrations/adapters/monday";
import { sheets } from "@/lib/integrations/adapters/sheets";
import { pmAdapters } from "@/lib/integrations/registry";
import type { AdapterCtx } from "@/lib/integrations/types";

process.env.TRELLO_API_KEY = "tk";
function mock(responses: unknown[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = vi.fn(async (url: string, init: RequestInit = {}) => { calls.push({ url, init }); return new Response(JSON.stringify(responses.shift() ?? {}), { status: 200 }); });
  return { f: f as unknown as typeof fetch, calls };
}
const ctx = (f: typeof fetch, config: Record<string, any> = {}): AdapterCtx => ({ tokens: { accessToken: "tok" }, config, fetch: f });
const b = (c: { init: RequestInit }) => JSON.parse(c.init.body as string);
const due = new Date("2026-10-16T17:00:00Z");

describe("registry", () => {
  it("implements the full adapter interface for every provider", () => {
    expect(Object.keys(pmAdapters).sort()).toEqual(["asana", "clickup", "github", "jira", "linear", "monday", "notion", "sheets", "todoist", "trello"]);
    for (const a of Object.values(pmAdapters)) for (const fn of ["createTask", "updateTask", "getTaskStatus", "listProjects", "listUsers", "handleWebhook", "authUrl", "exchangeCode"] as const) expect(typeof a[fn]).toBe("function");
  });
});

describe("asana", () => {
  it("creates a task in a project", async () => {
    const { f, calls } = mock([{ data: { gid: "123", permalink_url: "https://app.asana.com/0/1/123" } }]);
    const r = await asana.createTask(ctx(f, { defaultProject: "p1" }), { title: "T", priority: "HIGH", ownerExternalId: "u1", due });
    expect(r).toEqual({ externalId: "123", url: "https://app.asana.com/0/1/123" });
    expect(b(calls[0]).data).toMatchObject({ name: "T", projects: ["p1"], assignee: "u1", due_on: "2026-10-16" });
  });
  it("maps completed and webhook events", async () => {
    expect(await asana.getTaskStatus(ctx(mock([{ data: { completed: true } }]).f), "1")).toBe("DONE");
    const ev = await asana.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ events: [{ resource: { gid: "9", resource_type: "task" }, action: "changed" }, { resource: { gid: "8", resource_type: "story" } }] }) }, {});
    expect(ev).toEqual([{ externalId: "9", deleted: false }]);
  });
});

describe("trello", () => {
  it("creates a card with key/token and list", async () => {
    const { f, calls } = mock([{ id: "c1", shortUrl: "https://trello.com/c/x" }]);
    const r = await trello.createTask(ctx(f, { defaultProject: "list1" }), { title: "Card", priority: "LOW", due, ownerExternalId: "m1" });
    expect(r.externalId).toBe("c1");
    const u = new URL(calls[0].url);
    expect(u.searchParams.get("key")).toBe("tk");
    expect(u.searchParams.get("token")).toBe("tok");
    expect(u.searchParams.get("idList")).toBe("list1");
    expect(u.searchParams.get("idMembers")).toBe("m1");
  });
  it("flattens board lists and parses webhook completion", async () => {
    const lists = await trello.listProjects(ctx(mock([[{ id: "b", name: "Board", lists: [{ id: "l", name: "Todo" }] }]]).f));
    expect(lists).toEqual([{ id: "l", name: "Board / Todo", meta: { boardId: "b" } }]);
    const ev = await trello.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ action: { type: "updateCard", data: { card: { id: "c1", dueComplete: true } } } }) }, {});
    expect(ev).toEqual([{ externalId: "c1", status: "DONE" }]);
  });
  it("captures the token from the callback", async () => {
    expect((await trello.exchangeCode(new URLSearchParams({ token: "abc" }), "")).tokens.accessToken).toBe("abc");
  });
});

describe("clickup", () => {
  it("creates with ms due date, numeric assignee and priority", async () => {
    const { f, calls } = mock([{ id: "t1", url: "https://app.clickup.com/t/t1" }]);
    await clickup.createTask(ctx(f, { defaultProject: "L1" }), { title: "X", priority: "HIGH", ownerExternalId: "42", due });
    expect(calls[0].url).toBe("https://api.clickup.com/api/v2/list/L1/task");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("tok"); // no Bearer prefix
    expect(b(calls[0])).toMatchObject({ name: "X", assignees: [42], due_date: due.getTime(), priority: 2 });
  });
  it("maps status and webhook", async () => {
    expect(await clickup.getTaskStatus(ctx(mock([{ status: { status: "complete", type: "closed" } }]).f), "t")).toBe("DONE");
    const ev = await clickup.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ event: "taskStatusUpdated", task_id: "t1", history_items: [{ after: { status: "in progress", type: "custom" } }] }) }, {});
    expect(ev).toEqual([{ externalId: "t1", status: "IN_PROGRESS" }]);
  });
});

describe("linear", () => {
  it("issueCreate via GraphQL with priority/assignee/due", async () => {
    const { f, calls } = mock([{ data: { issueCreate: { success: true, issue: { id: "i1", identifier: "ENG-1", url: "https://linear.app/x/issue/ENG-1" } } } }]);
    const r = await linear.createTask(ctx(f, { defaultProject: "team1" }), { title: "Bug", priority: "MEDIUM", ownerExternalId: "u1", due });
    expect(r.externalId).toBe("i1");
    expect(b(calls[0]).variables.input).toMatchObject({ teamId: "team1", title: "Bug", priority: 3, assigneeId: "u1", dueDate: "2026-10-16" });
  });
  it("surfaces GraphQL errors", async () => {
    await expect(linear.getTaskStatus(ctx(mock([{ errors: [{ message: "nope" }] }]).f), "i")).rejects.toThrow(/nope/);
  });
  it("maps state types in webhooks", async () => {
    delete process.env.LINEAR_WEBHOOK_SECRET;
    const ev = await linear.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ type: "Issue", action: "update", data: { id: "i1", state: { type: "completed" } } }) }, {});
    expect(ev).toEqual([{ externalId: "i1", status: "DONE" }]);
  });
});

describe("monday", () => {
  it("create_item with column values", async () => {
    const { f, calls } = mock([{ data: { create_item: { id: "77" } } }, { data: { create_update: { id: "1" } } }]);
    const r = await monday.createTask(ctx(f, { defaultProject: "board1" }), { title: "Item", priority: "HIGH", ownerExternalId: "5", due, description: "d" });
    expect(r.externalId).toBe("77");
    const v = b(calls[0]).variables;
    expect(v.b).toBe("board1");
    expect(JSON.parse(v.v)).toMatchObject({ person: { personsAndTeams: [{ id: 5, kind: "person" }] }, date: { date: "2026-10-16" }, priority: { label: "High" }, status: { label: "Not started" } });
  });
  it("status + webhook", async () => {
    expect(await monday.getTaskStatus(ctx(mock([{ data: { items: [{ column_values: [{ text: "Done" }] }] } }]).f), "77")).toBe("DONE");
    const ev = await monday.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ event: { pulseId: 77, value: { label: { text: "Working on it" } } } }) }, {});
    expect(ev).toEqual([{ externalId: "77", status: "IN_PROGRESS" }]);
  });
});

describe("google sheets", () => {
  it("writes a header, then appends one row per task", async () => {
    const { f, calls } = mock([{}, {}, {}]); // rows() (empty) → header PUT → append
    const r = await sheets.createTask(ctx(f, { defaultProject: "sheet1" }), { title: "Row", priority: "LOW", ownerEmail: "a@b.c", due });
    expect(r.externalId).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[1].init.method).toBe("PUT");
    expect(calls[2].url).toContain(":append");
    expect(b(calls[2]).values[0].slice(1, 6)).toEqual(["Row", "a@b.c", "2026-10-16", "low", "To do"]);
  });
  it("updates the matching row and reads status", async () => {
    const rows = { values: [["ID"], ["abc", "T", "", "", "low", "To do", ""]] };
    const { f, calls } = mock([rows, {}]);
    await sheets.updateTask(ctx(f, { defaultProject: "s" }), "abc", { status: "DONE" });
    expect(calls[1].url).toContain("A2%3AG2");
    expect(b(calls[1]).values[0][5]).toBe("Done");
    expect(await sheets.getTaskStatus(ctx(mock([{ values: [["ID"], ["abc", "T", "", "", "", "Done"]] }]).f, { defaultProject: "s" }), "abc")).toBe("DONE");
  });
  it("requires a spreadsheet id", async () => {
    await expect(sheets.createTask(ctx(mock([]).f), { title: "x", priority: "LOW" })).rejects.toThrow(/spreadsheet/i);
  });
});
