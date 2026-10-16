export type FetchFn = typeof fetch;

export type Tokens = {
  accessToken: string;
  refreshToken?: string;
  /** epoch ms; undefined = non-expiring */
  expiresAt?: number;
  [k: string]: unknown;
};

export type Project = { id: string; name: string; meta?: Record<string, unknown> };
export type ExternalUser = { id: string; name: string; email?: string };

/** Provider-neutral task status. */
export type PmStatus = "TODO" | "IN_PROGRESS" | "DONE";

export type TaskInput = {
  title: string;
  description?: string | null;
  ownerExternalId?: string | null;
  ownerEmail?: string | null;
  due?: Date | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  projectId?: string | null;
  sourceUrl?: string | null;
};

export type TaskPatch = Partial<TaskInput> & { status?: PmStatus };

export type FieldMapping = Record<string, string>;

/** Everything an adapter call needs; `fetch` is injectable so adapters are unit-testable. */
export type AdapterCtx = {
  tokens: Tokens;
  config: Record<string, any>;
  fetch: FetchFn;
};

export type WebhookEvent = { externalId: string; status?: PmStatus; deleted?: boolean };

export type OAuthConfig = { clientId: string; clientSecret: string };

export interface PMAdapter {
  provider: string;
  label: string;
  /** false for providers where connect isn't a plain OAuth2 redirect (Trello) */
  authUrl(state: string, redirectUri: string): string;
  /** exchange callback params for tokens + any provider config (e.g. Jira cloudId) */
  exchangeCode(params: URLSearchParams, redirectUri: string, f?: FetchFn): Promise<{ tokens: Tokens; config?: Record<string, any> }>;
  refresh?(tokens: Tokens, f?: FetchFn): Promise<Tokens>;

  createTask(ctx: AdapterCtx, input: TaskInput): Promise<{ externalId: string; url?: string }>;
  updateTask(ctx: AdapterCtx, externalId: string, patch: TaskPatch): Promise<void>;
  getTaskStatus(ctx: AdapterCtx, externalId: string): Promise<PmStatus>;
  listProjects(ctx: AdapterCtx): Promise<Project[]>;
  listUsers(ctx: AdapterCtx): Promise<ExternalUser[]>;
  /** Register an inbound webhook with the provider; returns config to merge (e.g. webhook id). Best-effort. */
  registerWebhook?(ctx: AdapterCtx, url: string, config: Record<string, any>): Promise<Record<string, any> | void>;
  /** Verify + parse an inbound webhook into status events. Throws on bad signature. */
  handleWebhook(req: { headers: Record<string, string>; body: string; query: URLSearchParams }, config: Record<string, any>): Promise<WebhookEvent[]>;
}
