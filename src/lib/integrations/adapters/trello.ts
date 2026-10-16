import { api, env } from "../http";
import type { PMAdapter, AdapterCtx } from "../types";

const B = "https://api.trello.com/1";
const q = (ctx: AdapterCtx, extra: Record<string, string> = {}) => new URLSearchParams({ key: env("TRELLO_API_KEY"), token: ctx.tokens.accessToken, ...extra }).toString();

export const trello: PMAdapter = {
  provider: "trello",
  label: "Trello",
  // Trello's auth returns the token in the URL fragment, so we bounce through a client page that forwards it.
  authUrl(state, redirectUri) {
    const ret = `${new URL(redirectUri).origin}/integrations/trello-callback?state=${encodeURIComponent(state)}`;
    return `https://trello.com/1/authorize?${new URLSearchParams({ expiration: "never", name: "Notemaker", scope: "read,write", response_type: "token", key: env("TRELLO_API_KEY"), callback_method: "fetch", return_url: ret })}`;
  },
  async exchangeCode(params) {
    const token = params.get("token");
    if (!token) throw new Error("Trello did not return a token");
    return { tokens: { accessToken: token } };
  },
  async createTask(ctx, i) {
    const list = i.projectId ?? ctx.config.defaultProject;
    if (!list) throw new Error("Trello: no list selected");
    const body = new URLSearchParams({ idList: list, name: i.title, desc: [i.description, `Priority: ${i.priority.toLowerCase()}`, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n") });
    if (i.due) body.set("due", i.due.toISOString());
    if (i.ownerExternalId) body.set("idMembers", i.ownerExternalId);
    const r = await api(ctx.fetch, `${B}/cards?${q(ctx)}&${body}`, { method: "POST" });
    return { externalId: r.id, url: r.shortUrl };
  },
  async updateTask(ctx, id, p) {
    const b = new URLSearchParams();
    if (p.title) b.set("name", p.title);
    if (p.due !== undefined) b.set("due", p.due ? p.due.toISOString() : "");
    if (p.ownerExternalId) b.set("idMembers", p.ownerExternalId);
    if (p.status) b.set("dueComplete", String(p.status === "DONE"));
    if ([...b.keys()].length) await api(ctx.fetch, `${B}/cards/${id}?${q(ctx)}&${b}`, { method: "PUT" });
  },
  async getTaskStatus(ctx, id) {
    const r = await api(ctx.fetch, `${B}/cards/${id}?${q(ctx, { fields: "dueComplete,idList", list: "true" })}`);
    return r.dueComplete || /done|complete/i.test(r.list?.name ?? "") ? "DONE" : /progress|doing/i.test(r.list?.name ?? "") ? "IN_PROGRESS" : "TODO";
  },
  async listProjects(ctx) {
    const boards: any[] = await api(ctx.fetch, `${B}/members/me/boards?${q(ctx, { fields: "name", lists: "open" })}`);
    return boards.flatMap((b) => (b.lists ?? []).map((l: any) => ({ id: l.id, name: `${b.name} / ${l.name}`, meta: { boardId: b.id } })));
  },
  async listUsers(ctx) {
    const boardId = ctx.config.boardId;
    if (!boardId) return [];
    const ms: any[] = await api(ctx.fetch, `${B}/boards/${boardId}/members?${q(ctx, { fields: "fullName,username" })}`);
    return ms.map((m) => ({ id: m.id, name: m.fullName }));
  },
  async registerWebhook(ctx, url, config) {
    if (!config.boardId) return;
    const r = await api(ctx.fetch, `${B}/webhooks?${q(ctx, { callbackURL: url, idModel: config.boardId, description: "Notemaker" })}`, { method: "POST" });
    return { webhookId: r.id };
  },
  async handleWebhook(req) {
    const a = JSON.parse(req.body || "{}").action;
    if (!a || !a.data?.card?.id) return [];
    if (a.type === "deleteCard") return [{ externalId: a.data.card.id, deleted: true }];
    if (a.type === "updateCard") {
      if (a.data.card.dueComplete === true || /done|complete/i.test(a.data.listAfter?.name ?? "")) return [{ externalId: a.data.card.id, status: "DONE" }];
      if (a.data.card.dueComplete === false) return [{ externalId: a.data.card.id }];
      if (a.data.listAfter) return [{ externalId: a.data.card.id }];
    }
    return [];
  },
};
