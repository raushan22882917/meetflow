import { createHmac, timingSafeEqual } from "crypto";
import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus } from "../types";

const B = "https://api.asana.com/api/1.0";
const wsParam = (ctx: AdapterCtx) => (ctx.config.workspaceGid ? `workspace=${ctx.config.workspaceGid}` : "");

export const asana: PMAdapter = {
  provider: "asana",
  label: "Asana",
  authUrl(state, redirectUri) {
    return `https://app.asana.com/-/oauth_authorize?${new URLSearchParams({ client_id: env("ASANA_CLIENT_ID"), redirect_uri: redirectUri, response_type: "code", state })}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://app.asana.com/-/oauth_token", {
      form: { grant_type: "authorization_code", client_id: env("ASANA_CLIENT_ID"), client_secret: env("ASANA_CLIENT_SECRET"), redirect_uri: redirectUri, code: params.get("code")! },
    });
    const me = await api(f, `${B}/users/me`, { token: t.access_token });
    return {
      tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000 },
      config: { workspaceGid: me.data.workspaces?.[0]?.gid, userEmail: me.data.email },
    };
  },
  async refresh(tokens, f = fetch) {
    const t = await api(f, "https://app.asana.com/-/oauth_token", {
      form: { grant_type: "refresh_token", client_id: env("ASANA_CLIENT_ID"), client_secret: env("ASANA_CLIENT_SECRET"), refresh_token: tokens.refreshToken! },
    });
    return { accessToken: t.access_token, refreshToken: tokens.refreshToken, expiresAt: Date.now() + t.expires_in * 1000 };
  },
  async createTask(ctx, i) {
    const project = i.projectId ?? ctx.config.defaultProject;
    const data: Record<string, unknown> = {
      name: i.title,
      notes: [i.description, `Priority: ${i.priority.toLowerCase()}`, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n"),
      ...(project ? { projects: [project] } : { workspace: ctx.config.workspaceGid }),
      ...(i.ownerExternalId ? { assignee: i.ownerExternalId } : {}),
      ...(i.due ? { due_on: i.due.toISOString().slice(0, 10) } : {}),
    };
    const r = await api(ctx.fetch, `${B}/tasks`, { token: ctx.tokens.accessToken, json: { data } });
    return { externalId: r.data.gid, url: r.data.permalink_url };
  },
  async updateTask(ctx, id, p) {
    const data: Record<string, unknown> = {};
    if (p.title) data.name = p.title;
    if (p.due !== undefined) data.due_on = p.due ? p.due.toISOString().slice(0, 10) : null;
    if (p.ownerExternalId !== undefined) data.assignee = p.ownerExternalId;
    if (p.status) data.completed = p.status === "DONE";
    if (Object.keys(data).length) await api(ctx.fetch, `${B}/tasks/${id}`, { method: "PUT", token: ctx.tokens.accessToken, json: { data } });
  },
  async getTaskStatus(ctx, id) {
    const r = await api(ctx.fetch, `${B}/tasks/${id}?opt_fields=completed`, { token: ctx.tokens.accessToken });
    return r.data.completed ? "DONE" : "TODO";
  },
  async listProjects(ctx) {
    const r = await api(ctx.fetch, `${B}/projects?limit=100&${wsParam(ctx)}`, { token: ctx.tokens.accessToken });
    return r.data.map((p: any) => ({ id: p.gid, name: p.name }));
  },
  async listUsers(ctx) {
    const r = await api(ctx.fetch, `${B}/users?opt_fields=name,email&${wsParam(ctx)}`, { token: ctx.tokens.accessToken });
    return r.data.map((u: any) => ({ id: u.gid, name: u.name, email: u.email }));
  },
  async registerWebhook(ctx, url, config) {
    if (!config.defaultProject) return;
    const r = await api(ctx.fetch, `${B}/webhooks`, { token: ctx.tokens.accessToken, json: { data: { resource: config.defaultProject, target: url, filters: [{ resource_type: "task", action: "changed", fields: ["completed"] }] } } });
    return { webhookGid: r.data.gid };
  },
  async handleWebhook(req, config) {
    // Handshake (X-Hook-Secret) is answered by the route; here we verify event signatures.
    const sig = req.headers["x-hook-signature"];
    if (config.hookSecret && sig) {
      const exp = createHmac("sha256", config.hookSecret).update(req.body).digest("hex");
      if (exp.length !== sig.length || !timingSafeEqual(Buffer.from(exp), Buffer.from(sig))) throw new Error("Bad Asana signature");
    }
    const events: any[] = JSON.parse(req.body || "{}").events ?? [];
    return events.filter((e) => e.resource?.resource_type === "task").map((e) => ({ externalId: e.resource.gid, deleted: e.action === "deleted" }));
  },
};
