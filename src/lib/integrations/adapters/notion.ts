import { createHmac, timingSafeEqual } from "crypto";
import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus, TaskInput } from "../types";

const V = { "Notion-Version": "2022-06-28" };
const hdr = (ctx: AdapterCtx) => V;
const DEFAULT_MAP = { title: "Name", status: "Status", owner: "Owner", due: "Due", priority: "Priority" };
const NAMES = { TODO: "Not started", IN_PROGRESS: "In progress", DONE: "Done" } as const;

const map = (ctx: AdapterCtx) => ({ ...DEFAULT_MAP, ...(ctx.config.fieldMapping ?? {}) });

function toStatus(name?: string): PmStatus {
  const n = (name ?? "").toLowerCase();
  if (/done|complete|closed/.test(n)) return "DONE";
  if (/progress|doing|review/.test(n)) return "IN_PROGRESS";
  return "TODO";
}

/** Property name -> Notion type, e.g. { Name: "title", Status: "status" }. */
type Schema = Record<string, string>;

const schemaFrom = (properties: unknown): Schema | null => {
  const out: Schema = {};
  for (const [k, v] of Object.entries((properties ?? {}) as Record<string, { type?: string }>)) if (v?.type) out[k] = v.type;
  return Object.keys(out).length ? out : null;
};

/** A database may lack our Status/Owner/Due/Priority columns; asking it first avoids a 400 that blocks the whole sync. */
async function schemaOf(ctx: AdapterCtx, db: string): Promise<Schema | null> {
  try {
    const r = await api(ctx.fetch, `https://api.notion.com/v1/databases/${db}`, { token: ctx.tokens.accessToken, headers: hdr(ctx) });
    return schemaFrom(r.properties);
  } catch {
    return null; // unknown schema: fall back to sending everything, as before
  }
}

function props(ctx: AdapterCtx, i: Partial<TaskInput> & { status?: PmStatus }, schema: Schema | null = null) {
  const m = map(ctx);
  const p: Record<string, unknown> = {};
  const left: string[] = [];
  const has = (name: string, ...types: string[]) => !schema || types.includes(schema[name]);
  if (i.title) {
    const titleName = !schema || schema[m.title] === "title" ? m.title : Object.keys(schema).find((k) => schema[k] === "title") ?? m.title;
    p[titleName] = { title: [{ text: { content: i.title.slice(0, 200) } }] };
  }
  if (i.status && has(m.status, "status", "select")) p[m.status] = (schema ? schema[m.status] === "select" : ctx.config.statusType === "select") ? { select: { name: NAMES[i.status] } } : { status: { name: NAMES[i.status] } };
  if (i.ownerExternalId) { if (has(m.owner, "people")) p[m.owner] = { people: [{ id: i.ownerExternalId }] }; else left.push(`Owner: ${i.ownerEmail ?? i.ownerExternalId}`); }
  if (i.due !== undefined) { if (has(m.due, "date")) p[m.due] = { date: i.due ? { start: i.due.toISOString().slice(0, 10) } : null }; else if (i.due) left.push(`Due: ${i.due.toISOString().slice(0, 10)}`); }
  if (i.priority) { if (has(m.priority, "select")) p[m.priority] = { select: { name: i.priority[0] + i.priority.slice(1).toLowerCase() } }; else left.push(`Priority: ${i.priority[0] + i.priority.slice(1).toLowerCase()}`); }
  return { properties: p, left };
}

export const notion: PMAdapter = {
  provider: "notion",
  label: "Notion",
  authUrl(state, redirectUri) {
    const q = new URLSearchParams({ client_id: env("NOTION_CLIENT_ID"), response_type: "code", owner: "user", redirect_uri: redirectUri, state });
    return `https://api.notion.com/v1/oauth/authorize?${q}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const basic = Buffer.from(`${env("NOTION_CLIENT_ID")}:${env("NOTION_CLIENT_SECRET")}`).toString("base64");
    const t = await api(f, "https://api.notion.com/v1/oauth/token", {
      headers: { Authorization: `Basic ${basic}` },
      json: { grant_type: "authorization_code", code: params.get("code"), redirect_uri: redirectUri },
    });
    return { tokens: { accessToken: t.access_token }, config: { workspaceName: t.workspace_name, botId: t.bot_id } };
  },
  async createTask(ctx, input) {
    const db = input.projectId ?? ctx.config.defaultProject;
    if (!db) throw new Error("Notion: no database selected (Integrations → Notion → database)");
    const { properties, left } = props(ctx, { ...input, status: "TODO" }, await schemaOf(ctx, db));
    const text = [left.join(" · "), input.description ?? ""].filter(Boolean).join("\n\n");
    const r = await api(ctx.fetch, "https://api.notion.com/v1/pages", {
      token: ctx.tokens.accessToken,
      headers: hdr(ctx),
      json: {
        parent: { database_id: db },
        properties,
        children: text ? [{ object: "block", type: "paragraph", paragraph: { rich_text: [{ text: { content: text.slice(0, 1900) } }] } }] : [],
      },
    });
    return { externalId: r.id, url: r.url };
  },
  async updateTask(ctx, id, patch) {
    const page = await api(ctx.fetch, `https://api.notion.com/v1/pages/${id}`, { token: ctx.tokens.accessToken, headers: hdr(ctx) });
    const { properties } = props(ctx, patch, schemaFrom(page.properties));
    if (Object.keys(properties).length) await api(ctx.fetch, `https://api.notion.com/v1/pages/${id}`, { method: "PATCH", token: ctx.tokens.accessToken, headers: hdr(ctx), json: { properties } });
  },
  async getTaskStatus(ctx, id) {
    const r = await api(ctx.fetch, `https://api.notion.com/v1/pages/${id}`, { token: ctx.tokens.accessToken, headers: hdr(ctx) });
    const p = r.properties?.[map(ctx).status];
    return toStatus(p?.status?.name ?? p?.select?.name);
  },
  async listProjects(ctx) {
    const r = await api(ctx.fetch, "https://api.notion.com/v1/search", {
      token: ctx.tokens.accessToken, headers: hdr(ctx),
      json: { filter: { property: "object", value: "database" }, page_size: 100 },
    });
    return r.results.map((d: any) => ({ id: d.id, name: d.title?.map((t: any) => t.plain_text).join("") || "Untitled" }));
  },
  async listUsers(ctx) {
    const r = await api(ctx.fetch, "https://api.notion.com/v1/users?page_size=100", { token: ctx.tokens.accessToken, headers: hdr(ctx) });
    return r.results.filter((u: any) => u.type === "person").map((u: any) => ({ id: u.id, name: u.name, email: u.person?.email }));
  },
  async handleWebhook(req, config) {
    const body = JSON.parse(req.body);
    // Verification handshake carries a one-time token the admin pastes into Notion; accept without events.
    if (body.verification_token) return [];
    const sig = req.headers["x-notion-signature"];
    if (config.webhookToken && sig) {
      const exp = "sha256=" + createHmac("sha256", config.webhookToken).update(req.body).digest("hex");
      if (exp.length !== sig.length || !timingSafeEqual(Buffer.from(exp), Buffer.from(sig))) throw new Error("Bad Notion signature");
    }
    if (!body.entity?.id) return [];
    // Event payloads don't include properties; the sync layer re-reads status via getTaskStatus.
    return [{ externalId: body.entity.id }];
  },
};
