import { createHmac, timingSafeEqual } from "crypto";
import { api, env } from "../http";
import type { PMAdapter } from "../types";

const B = "https://api.todoist.com/api/v1";
const PRIO = { HIGH: 4, MEDIUM: 3, LOW: 1 } as const; // Todoist: 4 = urgent (red) … 1 = normal

/** Todoist API v1. Webhooks are configured in the Todoist App Console (not via API); the hourly poll heals gaps. */
export const todoist: PMAdapter = {
  provider: "todoist",
  label: "Todoist",
  authUrl(state, redirectUri) {
    return `https://app.todoist.com/oauth/authorize?${new URLSearchParams({ client_id: env("TODOIST_CLIENT_ID"), scope: "data:read_write", state, redirect_uri: redirectUri })}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://api.todoist.com/oauth/access_token", { json: { client_id: env("TODOIST_CLIENT_ID"), client_secret: env("TODOIST_CLIENT_SECRET"), code: params.get("code"), redirect_uri: redirectUri } });
    return { tokens: { accessToken: t.access_token } };
  },
  async createTask(ctx, i) {
    const body: Record<string, unknown> = {
      content: i.title.slice(0, 500),
      description: [i.description, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n"),
      priority: PRIO[i.priority],
      ...(i.projectId ?? ctx.config.defaultProject ? { project_id: i.projectId ?? ctx.config.defaultProject } : {}),
      ...(i.ownerExternalId ? { assignee_id: i.ownerExternalId } : {}),
      ...(i.due ? { due_date: i.due.toISOString().slice(0, 10) } : {}),
    };
    const r = await api(ctx.fetch, `${B}/tasks`, { token: ctx.tokens.accessToken, json: body });
    return { externalId: String(r.id), url: r.url ?? `https://app.todoist.com/app/task/${r.id}` };
  },
  async updateTask(ctx, id, p) {
    const body: Record<string, unknown> = {};
    if (p.title) body.content = p.title;
    if (p.priority) body.priority = PRIO[p.priority];
    if (p.due !== undefined) body.due_date = p.due ? p.due.toISOString().slice(0, 10) : null;
    if (p.ownerExternalId) body.assignee_id = p.ownerExternalId;
    if (Object.keys(body).length) await api(ctx.fetch, `${B}/tasks/${id}`, { token: ctx.tokens.accessToken, json: body });
    if (p.status === "DONE") await api(ctx.fetch, `${B}/tasks/${id}/close`, { method: "POST", token: ctx.tokens.accessToken });
    else if (p.status) await api(ctx.fetch, `${B}/tasks/${id}/reopen`, { method: "POST", token: ctx.tokens.accessToken }).catch(() => {});
  },
  async getTaskStatus(ctx, id) {
    const r = await api(ctx.fetch, `${B}/tasks/${id}`, { token: ctx.tokens.accessToken });
    return r.checked ? "DONE" : "TODO";
  },
  async listProjects(ctx) {
    const r = await api(ctx.fetch, `${B}/projects`, { token: ctx.tokens.accessToken });
    return (r.results ?? r).map((p: any) => ({ id: String(p.id), name: p.name }));
  },
  async listUsers(ctx) {
    const proj = ctx.config.defaultProject;
    if (!proj) return [];
    const r = await api(ctx.fetch, `${B}/projects/${proj}/collaborators`, { token: ctx.tokens.accessToken });
    return (r.results ?? r).map((u: any) => ({ id: String(u.id), name: u.name, email: u.email }));
  },
  async handleWebhook(req) {
    const secret = process.env.TODOIST_CLIENT_SECRET;
    const sig = req.headers["x-todoist-hmac-sha256"];
    if (secret && sig) {
      const exp = createHmac("sha256", secret).update(req.body).digest("base64");
      if (exp.length !== sig.length || !timingSafeEqual(Buffer.from(exp), Buffer.from(sig))) throw new Error("Bad Todoist signature");
    }
    const p = JSON.parse(req.body || "{}");
    const id = p.event_data?.id;
    if (!id) return [];
    if (p.event_name === "item:deleted") return [{ externalId: String(id), deleted: true }];
    if (p.event_name === "item:completed") return [{ externalId: String(id), status: "DONE" }];
    if (p.event_name === "item:uncompleted") return [{ externalId: String(id), status: "TODO" }];
    return [];
  },
};
