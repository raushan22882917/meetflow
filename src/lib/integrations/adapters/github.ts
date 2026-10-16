import { createHmac, timingSafeEqual } from "crypto";
import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus } from "../types";

const B = "https://api.github.com";
const H = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Notemaker" };
const LABEL = { HIGH: "priority: high", MEDIUM: "priority: medium", LOW: "priority: low" } as const;
const IN_PROGRESS = "in progress";

/** externalId = "owner/repo#123" so status reads and webhooks never need extra config. */
const ref = (id: string) => {
  const m = id.match(/^(.+\/.+)#(\d+)$/);
  if (!m) throw new Error(`Bad GitHub issue ref: ${id}`);
  return { repo: m[1], n: m[2] };
};
const status = (state: string, labels: { name: string }[] = []): PmStatus => (state === "closed" ? "DONE" : labels.some((l) => l.name.toLowerCase() === IN_PROGRESS) ? "IN_PROGRESS" : "TODO");

export const github: PMAdapter = {
  provider: "github",
  label: "GitHub Issues",
  authUrl(state, redirectUri) {
    return `https://github.com/login/oauth/authorize?${new URLSearchParams({ client_id: env("GITHUB_CLIENT_ID"), redirect_uri: redirectUri, scope: "repo write:repo_hook read:user", state })}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://github.com/login/oauth/access_token", { json: { client_id: env("GITHUB_CLIENT_ID"), client_secret: env("GITHUB_CLIENT_SECRET"), code: params.get("code"), redirect_uri: redirectUri } });
    if (t.error) throw new Error(`GitHub OAuth: ${t.error_description ?? t.error}`);
    const me = await api(f, `${B}/user`, { token: t.access_token, headers: H });
    return { tokens: { accessToken: t.access_token }, config: { login: me.login } };
  },
  async createTask(ctx, i) {
    const repo = i.projectId ?? ctx.config.defaultProject;
    if (!repo || !String(repo).includes("/")) throw new Error("GitHub: choose a repository (owner/name) as the default project");
    const body = [i.description, i.due && `**Due:** ${i.due.toISOString().slice(0, 10)}`, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n");
    const r = await api(ctx.fetch, `${B}/repos/${repo}/issues`, {
      token: ctx.tokens.accessToken, headers: H,
      json: { title: i.title.slice(0, 250), body, labels: [LABEL[i.priority]], ...(i.ownerExternalId ? { assignees: [i.ownerExternalId] } : {}) },
    });
    return { externalId: `${repo}#${r.number}`, url: r.html_url };
  },
  async updateTask(ctx, id, p) {
    const { repo, n } = ref(id);
    const cur = await api(ctx.fetch, `${B}/repos/${repo}/issues/${n}`, { token: ctx.tokens.accessToken, headers: H });
    const patch: Record<string, unknown> = {};
    if (p.title) patch.title = p.title;
    if (p.ownerExternalId) patch.assignees = [p.ownerExternalId];
    const labels = new Set<string>((cur.labels ?? []).map((l: { name: string }) => l.name));
    if (p.priority) { Object.values(LABEL).forEach((l) => labels.delete(l)); labels.add(LABEL[p.priority]); }
    if (p.status) {
      patch.state = p.status === "DONE" ? "closed" : "open";
      p.status === "IN_PROGRESS" ? labels.add(IN_PROGRESS) : labels.delete(IN_PROGRESS);
    }
    if (p.priority || p.status) patch.labels = [...labels];
    if (Object.keys(patch).length) await api(ctx.fetch, `${B}/repos/${repo}/issues/${n}`, { method: "PATCH", token: ctx.tokens.accessToken, headers: H, json: patch });
  },
  async getTaskStatus(ctx, id) {
    const { repo, n } = ref(id);
    const r = await api(ctx.fetch, `${B}/repos/${repo}/issues/${n}`, { token: ctx.tokens.accessToken, headers: H });
    return status(r.state, r.labels);
  },
  async listProjects(ctx) {
    const r = await api<any[]>(ctx.fetch, `${B}/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member`, { token: ctx.tokens.accessToken, headers: H });
    return r.filter((x) => x.has_issues).map((x) => ({ id: x.full_name, name: x.full_name }));
  },
  async listUsers(ctx) {
    const repo = ctx.config.defaultProject;
    if (!repo) return [];
    const r = await api<any[]>(ctx.fetch, `${B}/repos/${repo}/assignees?per_page=100`, { token: ctx.tokens.accessToken, headers: H });
    return r.map((u) => ({ id: u.login, name: u.login }));
  },
  async registerWebhook(ctx, url, config) {
    if (!config.defaultProject) return;
    const r = await api(ctx.fetch, `${B}/repos/${config.defaultProject}/hooks`, {
      token: ctx.tokens.accessToken, headers: H,
      json: { name: "web", active: true, events: ["issues"], config: { url, content_type: "json", secret: config.webhookSecret } },
    });
    return { githubHookId: r.id };
  },
  async handleWebhook(req, config) {
    const sig = req.headers["x-hub-signature-256"];
    if (config.webhookSecret && sig) {
      const exp = "sha256=" + createHmac("sha256", config.webhookSecret).update(req.body).digest("hex");
      if (exp.length !== sig.length || !timingSafeEqual(Buffer.from(exp), Buffer.from(sig))) throw new Error("Bad GitHub signature");
    }
    if (req.headers["x-github-event"] === "ping") return [];
    const p = JSON.parse(req.body || "{}");
    if (!p.issue || !p.repository) return [];
    const ext = `${p.repository.full_name}#${p.issue.number}`;
    if (p.action === "deleted") return [{ externalId: ext, deleted: true }];
    return [{ externalId: ext, status: status(p.issue.state, p.issue.labels) }];
  },
};
