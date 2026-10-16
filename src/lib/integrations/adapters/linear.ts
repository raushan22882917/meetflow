import { createHmac, timingSafeEqual } from "crypto";
import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus } from "../types";

const GQL = "https://api.linear.app/graphql";
const PRIO = { HIGH: 2, MEDIUM: 3, LOW: 4 } as const; // 0 none, 1 urgent, 2 high, 3 medium, 4 low

async function gql<T = any>(ctx: AdapterCtx, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const r = await api(ctx.fetch, GQL, { token: ctx.tokens.accessToken, json: { query, variables } });
  if (r.errors?.length) throw new Error(`Linear: ${r.errors[0].message}`);
  return r.data;
}
export const linearState = (type?: string): PmStatus => (type === "completed" || type === "canceled" ? "DONE" : type === "started" ? "IN_PROGRESS" : "TODO");

export const linear: PMAdapter = {
  provider: "linear",
  label: "Linear",
  authUrl(state, redirectUri) {
    return `https://linear.app/oauth/authorize?${new URLSearchParams({ client_id: env("LINEAR_CLIENT_ID"), redirect_uri: redirectUri, response_type: "code", scope: "read,write,issues:create", state, prompt: "consent" })}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://api.linear.app/oauth/token", {
      form: { grant_type: "authorization_code", client_id: env("LINEAR_CLIENT_ID"), client_secret: env("LINEAR_CLIENT_SECRET"), redirect_uri: redirectUri, code: params.get("code")! },
    });
    return { tokens: { accessToken: t.access_token, ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}), ...(t.expires_in ? { expiresAt: Date.now() + t.expires_in * 1000 } : {}) } };
  },
  /** Linear access tokens can be short-lived; when a refresh token was issued, renew automatically. */
  async refresh(tokens, f = fetch) {
    if (!tokens.refreshToken) throw new Error("Linear token expired and no refresh token is stored. Reconnect Linear.");
    const t = await api(f, "https://api.linear.app/oauth/token", { form: { grant_type: "refresh_token", client_id: env("LINEAR_CLIENT_ID"), client_secret: env("LINEAR_CLIENT_SECRET"), refresh_token: tokens.refreshToken } });
    return { accessToken: t.access_token, refreshToken: t.refresh_token ?? tokens.refreshToken, ...(t.expires_in ? { expiresAt: Date.now() + t.expires_in * 1000 } : {}) };
  },
  async createTask(ctx, i) {
    const teamId = i.projectId ?? ctx.config.defaultProject;
    if (!teamId) throw new Error("Linear: no team selected");
    const input = {
      teamId, title: i.title, priority: PRIO[i.priority],
      description: [i.description, i.sourceUrl && `Meeting: ${i.sourceUrl}`].filter(Boolean).join("\n\n"),
      ...(i.ownerExternalId ? { assigneeId: i.ownerExternalId } : {}),
      ...(i.due ? { dueDate: i.due.toISOString().slice(0, 10) } : {}),
    };
    const d = await gql(ctx, `mutation($input: IssueCreateInput!){ issueCreate(input:$input){ success issue{ id identifier url } } }`, { input });
    if (!d.issueCreate.success) throw new Error("Linear issueCreate failed");
    return { externalId: d.issueCreate.issue.id, url: d.issueCreate.issue.url };
  },
  async updateTask(ctx, id, p) {
    const input: Record<string, unknown> = {};
    if (p.title) input.title = p.title;
    if (p.priority) input.priority = PRIO[p.priority];
    if (p.due !== undefined) input.dueDate = p.due ? p.due.toISOString().slice(0, 10) : null;
    if (p.ownerExternalId !== undefined) input.assigneeId = p.ownerExternalId;
    if (p.status) {
      const want = p.status === "DONE" ? "completed" : p.status === "IN_PROGRESS" ? "started" : "unstarted";
      const d = await gql(ctx, `query($id:String!){ issue(id:$id){ team{ states{ nodes{ id type } } } } }`, { id });
      const st = d.issue.team.states.nodes.find((s: any) => s.type === want);
      if (st) input.stateId = st.id;
    }
    if (Object.keys(input).length) await gql(ctx, `mutation($id:String!,$input:IssueUpdateInput!){ issueUpdate(id:$id,input:$input){ success } }`, { id, input });
  },
  async getTaskStatus(ctx, id) {
    const d = await gql(ctx, `query($id:String!){ issue(id:$id){ state{ type } } }`, { id });
    return linearState(d.issue.state.type);
  },
  async listProjects(ctx) {
    const d = await gql(ctx, `{ teams{ nodes{ id name key } } }`);
    return d.teams.nodes.map((t: any) => ({ id: t.id, name: `${t.name} (${t.key})` }));
  },
  async listUsers(ctx) {
    const d = await gql(ctx, `{ users{ nodes{ id name email active } } }`);
    return d.users.nodes.filter((u: any) => u.active).map((u: any) => ({ id: u.id, name: u.name, email: u.email }));
  },
  async registerWebhook(ctx, url, config) {
    const d = await gql(ctx, `mutation($input:WebhookCreateInput!){ webhookCreate(input:$input){ success webhook{ id } } }`, { input: { url, teamId: config.defaultProject, resourceTypes: ["Issue"] } });
    return { webhookId: d.webhookCreate.webhook?.id };
  },
  async handleWebhook(req) {
    const secret = process.env.LINEAR_WEBHOOK_SECRET;
    const sig = req.headers["linear-signature"];
    if (secret) {
      const exp = createHmac("sha256", secret).update(req.body).digest("hex");
      if (!sig || exp.length !== sig.length || !timingSafeEqual(Buffer.from(exp), Buffer.from(sig))) throw new Error("Bad Linear signature");
    }
    const p = JSON.parse(req.body);
    if (p.type !== "Issue") return [];
    if (p.action === "remove") return [{ externalId: p.data.id, deleted: true }];
    return [{ externalId: p.data.id, status: linearState(p.data.state?.type) }];
  },
};
