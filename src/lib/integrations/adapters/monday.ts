import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus } from "../types";

const GQL = "https://api.monday.com/v2";
const COLS = { owner: "person", status: "status", due: "date", priority: "priority" };
const LABEL = { TODO: "Not started", IN_PROGRESS: "Working on it", DONE: "Done" } as const;
const cols = (ctx: AdapterCtx) => ({ ...COLS, ...(ctx.config.fieldMapping ?? {}) });

async function gql<T = any>(ctx: AdapterCtx, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const r = await api(ctx.fetch, GQL, { headers: { Authorization: ctx.tokens.accessToken, "API-Version": "2024-10" }, json: { query, variables } });
  if (r.errors?.length) throw new Error(`Monday: ${r.errors[0].message}`);
  return r.data;
}
export const mondayStatus = (label?: string): PmStatus => (/done/i.test(label ?? "") ? "DONE" : /working|progress|stuck/i.test(label ?? "") ? "IN_PROGRESS" : "TODO");

function columnValues(ctx: AdapterCtx, p: { ownerExternalId?: string | null; due?: Date | null; priority?: string; status?: PmStatus }) {
  const c = cols(ctx), v: Record<string, unknown> = {};
  if (p.ownerExternalId) v[c.owner] = { personsAndTeams: [{ id: Number(p.ownerExternalId), kind: "person" }] };
  if (p.due !== undefined) v[c.due] = p.due ? { date: p.due.toISOString().slice(0, 10) } : {};
  if (p.priority) v[c.priority] = { label: p.priority[0] + p.priority.slice(1).toLowerCase() };
  if (p.status) v[c.status] = { label: LABEL[p.status] };
  return JSON.stringify(v);
}

export const monday: PMAdapter = {
  provider: "monday",
  label: "Monday.com",
  authUrl(state, redirectUri) {
    return `https://auth.monday.com/oauth2/authorize?${new URLSearchParams({ client_id: env("MONDAY_CLIENT_ID"), redirect_uri: redirectUri, state })}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://auth.monday.com/oauth2/token", { json: { client_id: env("MONDAY_CLIENT_ID"), client_secret: env("MONDAY_CLIENT_SECRET"), code: params.get("code"), redirect_uri: redirectUri } });
    return { tokens: { accessToken: t.access_token } };
  },
  async createTask(ctx, i) {
    const board = i.projectId ?? ctx.config.defaultProject;
    if (!board) throw new Error("Monday: no board selected");
    const d = await gql(ctx, `mutation($b:ID!,$n:String!,$v:JSON){ create_item(board_id:$b,item_name:$n,column_values:$v){ id } }`, {
      b: board, n: i.title.slice(0, 250), v: columnValues(ctx, { ...i, status: "TODO" }),
    });
    const id = d.create_item.id;
    if (i.description || i.sourceUrl)
      await gql(ctx, `mutation($i:ID!,$b:String!){ create_update(item_id:$i,body:$b){ id } }`, { i: id, b: [i.description, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n") }).catch(() => {});
    return { externalId: id, url: `https://view.monday.com/pulse/${id}` };
  },
  async updateTask(ctx, id, p) {
    const d = await gql(ctx, `query($i:[ID!]){ items(ids:$i){ board{ id } } }`, { i: [id] });
    const board = d.items[0]?.board?.id;
    const vals = JSON.parse(columnValues(ctx, p));
    if (p.title) vals.name = p.title;
    const v = JSON.stringify(vals);
    if (v !== "{}") await gql(ctx, `mutation($b:ID!,$i:ID!,$v:JSON!){ change_multiple_column_values(board_id:$b,item_id:$i,column_values:$v){ id } }`, { b: board, i: id, v });
  },
  async getTaskStatus(ctx, id) {
    const d = await gql(ctx, `query($i:[ID!],$c:[String!]){ items(ids:$i){ column_values(ids:$c){ text } } }`, { i: [id], c: [cols(ctx).status] });
    return mondayStatus(d.items[0]?.column_values?.[0]?.text);
  },
  async listProjects(ctx) {
    const d = await gql(ctx, `{ boards(limit:100, state:active){ id name } }`);
    return d.boards.map((b: any) => ({ id: b.id, name: b.name }));
  },
  async listUsers(ctx) {
    const d = await gql(ctx, `{ users{ id name email } }`);
    return d.users.map((u: any) => ({ id: String(u.id), name: u.name, email: u.email }));
  },
  async registerWebhook(ctx, url, config) {
    if (!config.defaultProject) return;
    const d = await gql(ctx, `mutation($b:ID!,$u:String!){ create_webhook(board_id:$b,url:$u,event:change_status_column_value){ id } }`, { b: config.defaultProject, u: url });
    return { webhookId: d.create_webhook.id };
  },
  async handleWebhook(req) {
    const p = JSON.parse(req.body || "{}");
    const e = p.event;
    if (!e?.pulseId) return []; // `challenge` handshake is answered by the route
    if (e.type === "delete_pulse") return [{ externalId: String(e.pulseId), deleted: true }];
    return [{ externalId: String(e.pulseId), ...(e.value?.label?.text ? { status: mondayStatus(e.value.label.text) } : {}) }];
  },
};
