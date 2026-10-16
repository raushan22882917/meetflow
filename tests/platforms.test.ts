import { describe, expect, it, vi } from "vitest";
import { createHmac } from "crypto";
import { github } from "@/lib/integrations/adapters/github";
import { todoist } from "@/lib/integrations/adapters/todoist";
import { render, validateHookUrl } from "@/lib/comms/hooks";
import { buildIcs } from "@/lib/ics";
import { hashPassword, verifyPassword } from "@/lib/password";
import { pmAdapters } from "@/lib/integrations/registry";
import type { AdapterCtx } from "@/lib/integrations/types";

function mock(responses: unknown[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = vi.fn(async (url: string, init: RequestInit = {}) => { calls.push({ url, init }); return new Response(JSON.stringify(responses.shift() ?? {}), { status: 200 }); });
  return { f: f as unknown as typeof fetch, calls };
}
const ctx = (f: typeof fetch, config: Record<string, any> = {}): AdapterCtx => ({ tokens: { accessToken: "tok" }, config, fetch: f });
const body = (c: { init: RequestInit }) => JSON.parse(c.init.body as string);
const due = new Date("2026-10-16T17:00:00Z");

describe("registry now has 10 PM providers", () => {
  it("includes github and todoist", () => expect(Object.keys(pmAdapters).sort()).toEqual(["asana", "clickup", "github", "jira", "linear", "monday", "notion", "sheets", "todoist", "trello"]));
});

describe("github adapter", () => {
  it("creates an issue with labels, assignee and due date in the body; id is owner/repo#n", async () => {
    const { f, calls } = mock([{ number: 12, html_url: "https://github.com/acme/app/issues/12" }]);
    const r = await github.createTask(ctx(f, { defaultProject: "acme/app" }), { title: "Fix retries", priority: "HIGH", ownerExternalId: "priya", due, description: "details" });
    expect(r).toEqual({ externalId: "acme/app#12", url: "https://github.com/acme/app/issues/12" });
    expect(calls[0].url).toBe("https://api.github.com/repos/acme/app/issues");
    expect(body(calls[0])).toMatchObject({ title: "Fix retries", labels: ["priority: high"], assignees: ["priya"] });
    expect(body(calls[0]).body).toContain("**Due:** 2026-10-16");
  });
  it("requires owner/name", async () => {
    await expect(github.createTask(ctx(mock([]).f, { defaultProject: "nope" }), { title: "x", priority: "LOW" })).rejects.toThrow(/repository/);
  });
  it("closes the issue and swaps priority labels on update", async () => {
    const { f, calls } = mock([{ labels: [{ name: "priority: low" }, { name: "bug" }] }, {}]);
    await github.updateTask(ctx(f), "acme/app#12", { status: "DONE", priority: "HIGH" });
    expect(body(calls[1])).toMatchObject({ state: "closed" });
    expect(body(calls[1]).labels.sort()).toEqual(["bug", "priority: high"]);
  });
  it("maps issue state and verifies webhook signatures", async () => {
    expect(await github.getTaskStatus(ctx(mock([{ state: "open", labels: [{ name: "in progress" }] }]).f), "a/b#1")).toBe("IN_PROGRESS");
    const raw = JSON.stringify({ action: "closed", issue: { number: 7, state: "closed", labels: [] }, repository: { full_name: "acme/app" } });
    const sig = "sha256=" + createHmac("sha256", "s3").update(raw).digest("hex");
    expect(await github.handleWebhook({ headers: { "x-hub-signature-256": sig }, query: new URLSearchParams(), body: raw }, { webhookSecret: "s3" })).toEqual([{ externalId: "acme/app#7", status: "DONE" }]);
    await expect(github.handleWebhook({ headers: { "x-hub-signature-256": "sha256=" + "0".repeat(64) }, query: new URLSearchParams(), body: raw }, { webhookSecret: "s3" })).rejects.toThrow();
  });
});

describe("todoist adapter (API v1)", () => {
  it("creates a task with snake_case fields and priority mapping", async () => {
    const { f, calls } = mock([{ id: "999", url: "https://app.todoist.com/app/task/x-999" }]);
    const r = await todoist.createTask(ctx(f, { defaultProject: "p1" }), { title: "Send deck", priority: "HIGH", ownerExternalId: "u5", due });
    expect(r.externalId).toBe("999");
    expect(calls[0].url).toBe("https://api.todoist.com/api/v1/tasks");
    expect(body(calls[0])).toMatchObject({ content: "Send deck", project_id: "p1", priority: 4, assignee_id: "u5", due_date: "2026-10-16" });
  });
  it("closes and reopens via dedicated endpoints; reads checked", async () => {
    const a = mock([{}]);
    await todoist.updateTask(ctx(a.f), "999", { status: "DONE" });
    expect(a.calls[0].url).toBe("https://api.todoist.com/api/v1/tasks/999/close");
    const b = mock([{}]);
    await todoist.updateTask(ctx(b.f), "999", { status: "TODO" });
    expect(b.calls[0].url).toBe("https://api.todoist.com/api/v1/tasks/999/reopen");
    expect(await todoist.getTaskStatus(ctx(mock([{ checked: true }]).f), "999")).toBe("DONE");
  });
  it("parses completion webhooks", async () => {
    delete process.env.TODOIST_CLIENT_SECRET;
    expect(await todoist.handleWebhook({ headers: {}, query: new URLSearchParams(), body: JSON.stringify({ event_name: "item:completed", event_data: { id: 55 } }) }, {})).toEqual([{ externalId: "55", status: "DONE" }]);
  });
});

describe("chat hooks", () => {
  const m = { title: "Due today: Send deck", text: "Owner: Priya <b>", links: [{ label: "Done", url: "https://x.test/a" }] };
  it("renders a Discord embed with markdown links", () => {
    const r: any = render("discord", m);
    expect(r.embeds[0].description).toContain("[Done](https://x.test/a)");
  });
  it("renders a Google Chat card with escaped text and a button", () => {
    const r: any = render("gchat", m);
    const w = r.cardsV2[0].card.sections[0].widgets;
    expect(w[0].textParagraph.text).toContain("&lt;b&gt;");
    expect(w[1].buttonList.buttons[0].onClick.openLink.url).toBe("https://x.test/a");
  });
  it("renders Telegram HTML with an inline keyboard and escapes input", () => {
    const r: any = render("telegram", m);
    expect(r.parse_mode).toBe("HTML");
    expect(r.text).toContain("&lt;b&gt;");
    expect(r.reply_markup.inline_keyboard[0][0]).toEqual({ text: "Done", url: "https://x.test/a" });
  });
  it("only accepts real webhook hosts (SSRF guard)", () => {
    expect(validateHookUrl("discord", "https://discord.com/api/webhooks/123456/abc-DEF_1")).toBeTruthy();
    expect(() => validateHookUrl("discord", "https://evil.com/api/webhooks/123/abc")).toThrow();
    expect(() => validateHookUrl("discord", "http://169.254.169.254/")).toThrow();
    expect(validateHookUrl("gchat", "https://chat.googleapis.com/v1/spaces/AAA/messages?key=k&token=t")).toBeTruthy();
    expect(() => validateHookUrl("gchat", "https://chat.googleapis.com.evil.com/v1/spaces/A/messages?x")).toThrow();
    expect(validateHookUrl("teams", "https://acme.webhook.office.com/webhookb2/abc")).toBeTruthy();
    expect(() => validateHookUrl("teams", "https://localhost/webhook.office.com/")).toThrow();
  });
});

describe("calendar feed (ICS)", () => {
  it("builds valid, escaped, folded all-day events", () => {
    const ics = buildIcs([{ id: "t1", title: "Send deck, then; call\nPriya " + "x".repeat(120), description: null, due: new Date("2026-10-16T17:00:00Z"), priority: "HIGH", status: "TODO", workspaceName: "Acme" }, { id: "t2", title: "Done thing", description: "d", due: new Date("2026-10-17T00:00:00Z"), priority: "LOW", status: "DONE", workspaceName: "Acme" }], "Notemaker tasks");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261016");
    expect(ics).toContain("DTEND;VALUE=DATE:20261017");
    expect(ics).toContain("\\,");
    expect(ics).toContain("\;");
    expect(ics).toContain("\\n");
    expect(ics).toContain("☐ ");
    expect(ics).toContain("✓ ");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(90);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(2);
  });
});

describe("passwords", () => {
  it("hashes with a salt and verifies", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("s1$")).toBe(true);
    expect(h).not.toContain("correct");
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", null)).toBe(false);
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});

import { linear } from "@/lib/integrations/adapters/linear";
describe("linear token lifecycle", () => {
  it("stores the refresh token and expiry from the code exchange", async () => {
    process.env.LINEAR_CLIENT_ID = "cid"; process.env.LINEAR_CLIENT_SECRET = "sec";
    const { f } = mock([{ access_token: "a1", refresh_token: "r1", expires_in: 86400 }]);
    const r = await linear.exchangeCode(new URLSearchParams({ code: "c" }), "https://x/cb", f);
    expect(r.tokens).toMatchObject({ accessToken: "a1", refreshToken: "r1" });
    expect(r.tokens.expiresAt! - Date.now()).toBeGreaterThan(80_000_000);
  });
  it("refreshes with the stored refresh token and keeps it when Linear doesn't rotate it", async () => {
    const { f, calls } = mock([{ access_token: "a2", expires_in: 86400 }]);
    const t = await linear.refresh!({ accessToken: "a1", refreshToken: "r1" }, f);
    expect(t).toMatchObject({ accessToken: "a2", refreshToken: "r1" });
    expect(String(calls[0].init.body)).toContain("grant_type=refresh_token");
    await expect(linear.refresh!({ accessToken: "x" }, mock([]).f)).rejects.toThrow(/Reconnect/);
  });
});
