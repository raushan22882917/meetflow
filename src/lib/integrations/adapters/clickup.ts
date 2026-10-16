import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus } from "../types";

const B = "https://api.clickup.com/api/v2";
const auth = (ctx: AdapterCtx) => ({ Authorization: ctx.tokens.accessToken });
const PRIO = { HIGH: 2, MEDIUM: 3, LOW: 4 } as const; // 1 urgent, 2 high, 3 normal, 4 low

export function clickupStatus(s: { status?: string; type?: string } | undefined): PmStatus {
  if (s?.type === "closed" || /done|complete|closed/i.test(s?.status ?? "")) return "DONE";
  if (/progress|doing|review/i.test(s?.status ?? "")) return "IN_PROGRESS";
  return "TODO";
}

export const clickup: PMAdapter = {
  provider: "clickup",
  label: "ClickUp",
  authUrl(state, redirectUri) {
    return `https://app.clickup.com/api?${new URLSearchParams({ client_id: env("CLICKUP_CLIENT_ID"), redirect_uri: redirectUri, state })}`;
  },
  async exchangeCode(params, _r, f = fetch) {
    const t = await api(f, `${B}/oauth/token`, { json: { client_id: env("CLICKUP_CLIENT_ID"), client_secret: env("CLICKUP_CLIENT_SECRET"), code: params.get("code") } });
    const teams = await api(f, `${B}/team`, { headers: { Authorization: t.access_token } });
    return { tokens: { accessToken: t.access_token }, config: { teamId: teams.teams?.[0]?.id } };
  },
  async createTask(ctx, i) {
    const list = i.projectId ?? ctx.config.defaultProject;
    if (!list) throw new Error("ClickUp: no list selected");
    const body: Record<string, unknown> = {
      name: i.title,
      description: [i.description, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n"),
      priority: PRIO[i.priority],
      ...(i.ownerExternalId ? { assignees: [Number(i.ownerExternalId)] } : {}),
      ...(i.due ? { due_date: i.due.getTime(), due_date_time: true } : {}),
    };
    const r = await api(ctx.fetch, `${B}/list/${list}/task`, { headers: auth(ctx), json: body });
    return { externalId: r.id, url: r.url };
  },
  async updateTask(ctx, id, p) {
    const body: Record<string, unknown> = {};
    if (p.title) body.name = p.title;
    if (p.priority) body.priority = PRIO[p.priority];
    if (p.due !== undefined) body.due_date = p.due ? p.due.getTime() : null;
    if (p.ownerExternalId) body.assignees = { add: [Number(p.ownerExternalId)] };
    if (p.status) body.status = p.status === "DONE" ? "complete" : p.status === "IN_PROGRESS" ? "in progress" : "to do";
    if (Object.keys(body).length) await api(ctx.fetch, `${B}/task/${id}`, { method: "PUT", headers: auth(ctx), json: body });
  },
  async getTaskStatus(ctx, id) {
    const r = await api(ctx.fetch, `${B}/task/${id}`, { headers: auth(ctx) });
    return clickupStatus(r.status);
  },
  async listProjects(ctx) {
    const out: { id: string; name: string }[] = [];
    const teamId = ctx.config.teamId;
    const spaces = (await api(ctx.fetch, `${B}/team/${teamId}/space?archived=false`, { headers: auth(ctx) })).spaces ?? [];
    for (const s of spaces) {
      const [lists, folders] = await Promise.all([
        api(ctx.fetch, `${B}/space/${s.id}/list?archived=false`, { headers: auth(ctx) }),
        api(ctx.fetch, `${B}/space/${s.id}/folder?archived=false`, { headers: auth(ctx) }),
      ]);
      for (const l of lists.lists ?? []) out.push({ id: l.id, name: `${s.name} / ${l.name}` });
      for (const fo of folders.folders ?? []) for (const l of fo.lists ?? []) out.push({ id: l.id, name: `${s.name} / ${fo.name} / ${l.name}` });
    }
    return out;
  },
  async listUsers(ctx) {
    const r = await api(ctx.fetch, `${B}/team`, { headers: auth(ctx) });
    return (r.teams ?? []).flatMap((t: any) => t.members.map((m: any) => ({ id: String(m.user.id), name: m.user.username, email: m.user.email })));
  },
  async registerWebhook(ctx, url, config) {
    const r = await api(ctx.fetch, `${B}/team/${config.teamId}/webhook`, { headers: auth(ctx), json: { endpoint: url, events: ["taskStatusUpdated", "taskDeleted"] } });
    return { webhookId: r.id };
  },
  async handleWebhook(req) {
    const p = JSON.parse(req.body || "{}");
    if (!p.task_id) return [];
    if (p.event === "taskDeleted") return [{ externalId: p.task_id, deleted: true }];
    const after = p.history_items?.[0]?.after;
    return [{ externalId: p.task_id, ...(after ? { status: clickupStatus(after) } : {}) }];
  },
};
