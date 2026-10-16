import { randomUUID } from "crypto";
import { api, env } from "../http";
import type { PMAdapter, AdapterCtx, PmStatus } from "../types";

const B = "https://sheets.googleapis.com/v4/spreadsheets";
const TAB = "Tasks";
const HEADER = ["ID", "Task", "Owner", "Due", "Priority", "Status", "Meeting"];

const sid = (ctx: AdapterCtx) => {
  const id = ctx.config.defaultProject ?? ctx.config.spreadsheetId;
  if (!id) throw new Error("Google Sheets: set the spreadsheet ID in Integrations → Google Sheets");
  return id as string;
};
const rangeUrl = (ctx: AdapterCtx, r: string) => `${B}/${sid(ctx)}/values/${encodeURIComponent(r)}`;
const LABEL = { TODO: "To do", IN_PROGRESS: "In progress", DONE: "Done" } as const;
export const sheetStatus = (s?: string): PmStatus => (/done|complete/i.test(s ?? "") ? "DONE" : /progress/i.test(s ?? "") ? "IN_PROGRESS" : "TODO");

async function rows(ctx: AdapterCtx): Promise<string[][]> {
  const r = await api(ctx.fetch, rangeUrl(ctx, `${TAB}!A:G`), { token: ctx.tokens.accessToken });
  return r.values ?? [];
}
async function ensureHeader(ctx: AdapterCtx) {
  const r = await rows(ctx).catch(() => []);
  if (!r.length) await api(ctx.fetch, `${rangeUrl(ctx, `${TAB}!A1:G1`)}?valueInputOption=RAW`, { method: "PUT", token: ctx.tokens.accessToken, json: { values: [HEADER] } });
}

/** Fallback "PM tool": one row per task. Task id (col A) is the external id; webhooks don't exist so status is polled (lib/integrations/poll.ts). */
export const sheets: PMAdapter = {
  provider: "sheets",
  label: "Google Sheets",
  authUrl(state, redirectUri) {
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), redirect_uri: redirectUri, response_type: "code", scope: "https://www.googleapis.com/auth/spreadsheets", access_type: "offline", prompt: "consent", state })}`;
  },
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://oauth2.googleapis.com/token", { form: { code: params.get("code")!, client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), redirect_uri: redirectUri, grant_type: "authorization_code" } });
    return { tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 } };
  },
  async refresh(tokens, f = fetch) {
    const t = await api(f, "https://oauth2.googleapis.com/token", { form: { client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: tokens.refreshToken!, grant_type: "refresh_token" } });
    return { accessToken: t.access_token, refreshToken: tokens.refreshToken, expiresAt: Date.now() + t.expires_in * 1000 };
  },
  async createTask(ctx, i) {
    await ensureHeader(ctx);
    const id = randomUUID();
    await api(ctx.fetch, `${rangeUrl(ctx, `${TAB}!A:G`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
      token: ctx.tokens.accessToken,
      json: { values: [[id, i.title, i.ownerEmail ?? "", i.due ? i.due.toISOString().slice(0, 10) : "", i.priority.toLowerCase(), LABEL.TODO, i.sourceUrl ?? ""]] },
    });
    return { externalId: id, url: `https://docs.google.com/spreadsheets/d/${sid(ctx)}` };
  },
  async updateTask(ctx, id, p) {
    const all = await rows(ctx);
    const idx = all.findIndex((r) => r[0] === id);
    if (idx < 0) return;
    const r = [...all[idx]];
    while (r.length < 7) r.push("");
    if (p.title) r[1] = p.title;
    if (p.ownerEmail) r[2] = p.ownerEmail;
    if (p.due !== undefined) r[3] = p.due ? p.due.toISOString().slice(0, 10) : "";
    if (p.priority) r[4] = p.priority.toLowerCase();
    if (p.status) r[5] = LABEL[p.status];
    await api(ctx.fetch, `${rangeUrl(ctx, `${TAB}!A${idx + 1}:G${idx + 1}`)}?valueInputOption=USER_ENTERED`, { method: "PUT", token: ctx.tokens.accessToken, json: { values: [r] } });
  },
  async getTaskStatus(ctx, id) {
    return sheetStatus((await rows(ctx)).find((r) => r[0] === id)?.[5]);
  },
  async listProjects(ctx) {
    const id = ctx.config.defaultProject ?? ctx.config.spreadsheetId;
    return id ? [{ id, name: `Spreadsheet ${id}` }] : [];
  },
  async listUsers() {
    return [];
  },
  async handleWebhook() {
    return [];
  },
};

/** All rows as {externalId, status} for polling. */
export async function sheetSnapshot(ctx: AdapterCtx) {
  return (await rows(ctx)).slice(1).filter((r) => r[0]).map((r) => ({ externalId: r[0], status: sheetStatus(r[5]) }));
}
