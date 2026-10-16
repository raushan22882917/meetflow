import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, TaskInput, PmStatus, FetchFn } from "../types";

const PRIORITY = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" } as const;
const base = (ctx: AdapterCtx) => `https://api.atlassian.com/ex/jira/${ctx.config.cloudId}/rest/api/3`;

const adf = (text: string) => ({
  type: "doc",
  version: 1,
  content: text.split("\n").filter(Boolean).map((t) => ({ type: "paragraph", content: [{ type: "text", text: t }] })),
});

export const categoryToStatus = (key?: string): PmStatus => (key === "done" ? "DONE" : key === "indeterminate" ? "IN_PROGRESS" : "TODO");

export const jira: PMAdapter = {
  provider: "jira",
  label: "Jira",
  authUrl(state, redirectUri) {
    const q = new URLSearchParams({
      audience: "api.atlassian.com",
      client_id: env("JIRA_CLIENT_ID"),
      scope: "read:jira-work write:jira-work read:jira-user manage:jira-webhook offline_access",
      redirect_uri: redirectUri,
      state,
      response_type: "code",
      prompt: "consent",
    });
    return `https://auth.atlassian.com/authorize?${q}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://auth.atlassian.com/oauth/token", {
      json: { grant_type: "authorization_code", client_id: env("JIRA_CLIENT_ID"), client_secret: env("JIRA_CLIENT_SECRET"), code: params.get("code"), redirect_uri: redirectUri },
    });
    const sites = await api<{ id: string; url: string; name: string }[]>(f, "https://api.atlassian.com/oauth/token/accessible-resources", { token: t.access_token });
    if (!sites.length) throw new Error("No accessible Jira sites for this account");
    return {
      tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 },
      config: { cloudId: sites[0].id, siteUrl: sites[0].url, siteName: sites[0].name },
    };
  },
  async refresh(tokens, f = fetch) {
    const t = await api(f, "https://auth.atlassian.com/oauth/token", {
      json: { grant_type: "refresh_token", client_id: env("JIRA_CLIENT_ID"), client_secret: env("JIRA_CLIENT_SECRET"), refresh_token: tokens.refreshToken },
    });
    return { accessToken: t.access_token, refreshToken: t.refresh_token ?? tokens.refreshToken, expiresAt: Date.now() + t.expires_in * 1000 };
  },
  async createTask(ctx, input: TaskInput) {
    const project = input.projectId ?? ctx.config.defaultProject;
    if (!project) throw new Error("Jira: no project selected (Integrations → Jira → default project)");
    const fm = ctx.config.fieldMapping ?? {};
    const fields: Record<string, unknown> = {
      project: { key: project },
      summary: input.title.slice(0, 250),
      issuetype: { name: fm.issueType ?? "Task" },
      description: adf([input.description, input.sourceUrl && `From meeting: ${input.sourceUrl}`].filter(Boolean).join("\n") || input.title),
      priority: { name: PRIORITY[input.priority] },
    };
    if (input.ownerExternalId) fields.assignee = { accountId: input.ownerExternalId };
    if (input.due) fields.duedate = input.due.toISOString().slice(0, 10);
    const r = await api<{ key: string }>(ctx.fetch, `${base(ctx)}/issue`, { token: ctx.tokens.accessToken, json: { fields } });
    return { externalId: r.key, url: `${ctx.config.siteUrl}/browse/${r.key}` };
  },
  async updateTask(ctx, key, patch) {
    const fields: Record<string, unknown> = {};
    if (patch.title) fields.summary = patch.title;
    if (patch.priority) fields.priority = { name: PRIORITY[patch.priority] };
    if (patch.due !== undefined) fields.duedate = patch.due ? patch.due.toISOString().slice(0, 10) : null;
    if (patch.ownerExternalId !== undefined) fields.assignee = patch.ownerExternalId ? { accountId: patch.ownerExternalId } : null;
    if (Object.keys(fields).length) await api(ctx.fetch, `${base(ctx)}/issue/${key}`, { method: "PUT", token: ctx.tokens.accessToken, json: { fields } });
    if (patch.status) {
      const { transitions } = await api<{ transitions: { id: string; to: { statusCategory: { key: string } } }[] }>(ctx.fetch, `${base(ctx)}/issue/${key}/transitions`, { token: ctx.tokens.accessToken });
      const want = patch.status === "DONE" ? "done" : patch.status === "IN_PROGRESS" ? "indeterminate" : "new";
      const t = transitions.find((x) => x.to.statusCategory.key === want);
      if (t) await api(ctx.fetch, `${base(ctx)}/issue/${key}/transitions`, { token: ctx.tokens.accessToken, json: { transition: { id: t.id } } });
    }
  },
  async getTaskStatus(ctx, key) {
    const r = await api(ctx.fetch, `${base(ctx)}/issue/${key}?fields=status`, { token: ctx.tokens.accessToken });
    return categoryToStatus(r.fields?.status?.statusCategory?.key);
  },
  async listProjects(ctx) {
    const r = await api(ctx.fetch, `${base(ctx)}/project/search?maxResults=100`, { token: ctx.tokens.accessToken });
    return r.values.map((p: any) => ({ id: p.key, name: `${p.name} (${p.key})` }));
  },
  async listUsers(ctx) {
    const r = await api<any[]>(ctx.fetch, `${base(ctx)}/users/search?maxResults=200`, { token: ctx.tokens.accessToken });
    return r.filter((u) => u.accountType === "atlassian").map((u) => ({ id: u.accountId, name: u.displayName, email: u.emailAddress }));
  },
  async handleWebhook(req) {
    const p = JSON.parse(req.body);
    const issue = p.issue;
    if (!issue?.key) return [];
    if (p.webhookEvent === "jira:issue_deleted") return [{ externalId: issue.key, deleted: true }];
    return [{ externalId: issue.key, status: categoryToStatus(issue.fields?.status?.statusCategory?.key) }];
  },
};

/** Register a dynamic webhook (Jira OAuth apps). Best-effort at connect time. */
export async function registerJiraWebhook(ctx: AdapterCtx, url: string, projectKey: string, f: FetchFn = fetch) {
  return api(f, `${base(ctx)}/webhook`, {
    token: ctx.tokens.accessToken,
    json: { url, webhooks: [{ events: ["jira:issue_updated", "jira:issue_deleted"], jqlFilter: `project = ${projectKey}` }] },
  });
}
