import { db } from "./db";
import { api, env } from "./integrations/http";
import { adapterCtx } from "./integrations/store";
import type { PMAdapter, Tokens } from "./integrations/types";
import { addDoc } from "./knowledge";
import { HttpError } from "./rbac";

const googleRefresh: NonNullable<PMAdapter["refresh"]> = async (t: Tokens, f = fetch) => {
  const r = await api(f, "https://oauth2.googleapis.com/token", {
    form: { client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: t.refreshToken!, grant_type: "refresh_token" },
  });
  return { accessToken: r.access_token, refreshToken: t.refreshToken, expiresAt: Date.now() + r.expires_in * 1000 };
};

async function googleWorkspaceCtx(workspaceId: string) {
  const row = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "google-workspace" } } });
  if (!row) throw new HttpError(400, "Gmail is not connected. Connect it in Integrations.");
  return adapterCtx(row, { refresh: googleRefresh } as PMAdapter);
}

async function googleDriveCtx(workspaceId: string) {
  const row = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "google-drive" } } });
  if (!row) throw new HttpError(400, "Google Drive is not connected. Connect it in Integrations.");
  return adapterCtx(row, { refresh: googleRefresh } as PMAdapter);
}

export async function hasGoogleWorkspace(workspaceId: string): Promise<boolean> {
  return !!(await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "google-workspace" } }, select: { id: true } }));
}

/**
 * What the browser needs to open Google's file picker. The token is Drive-only (drive.file): it can only
 * touch files the user picks, and it is never the Gmail token.
 */
export async function getDrivePickerConfig(workspaceId: string) {
  const apiKey = process.env.GOOGLE_PICKER_API_KEY;
  const appId = process.env.GOOGLE_PICKER_APP_ID;
  if (!apiKey || !appId) throw new HttpError(503, "The Google file picker is not configured on this server.");
  const ctx = await googleDriveCtx(workspaceId);
  return { accessToken: ctx.tokens.accessToken, apiKey, appId };
}

const SYNCABLE = ["application/vnd.google-apps.document", "application/pdf", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation"];

export async function syncGoogleDocToKnowledge(workspaceId: string, userId: string | null, fileId: string) {
  const ctx = await googleDriveCtx(workspaceId);
  const meta = await api<any>(ctx.fetch, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType`, { token: ctx.tokens.accessToken });
  if (!SYNCABLE.includes(String(meta.mimeType))) throw new HttpError(400, `${meta.name}: this file type can't be added. Use a Google Doc, PDF, Word, PowerPoint or text file.`);
  const isGoogleDoc = meta.mimeType === "application/vnd.google-apps.document";
  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await ctx.fetch(url, { headers: { Authorization: `Bearer ${ctx.tokens.accessToken}` } });
  if (!res.ok) throw new HttpError(502, `Google Drive download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const filename = isGoogleDoc && !String(meta.name).endsWith(".txt") ? `${meta.name}.txt` : String(meta.name);
  return addDoc(workspaceId, userId, filename, buf, { source: isGoogleDoc ? "gdocs" : "gdrive", externalId: fileId });
}

export async function sendGmail(workspaceId: string, to: string, subject: string, html: string) {
  const ctx = await googleWorkspaceCtx(workspaceId);
  const rawMime = [
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=utf-8",
    "",
    html,
  ].join("\r\n");
  const raw = Buffer.from(rawMime, "utf8").toString("base64url");
  return api(ctx.fetch, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    token: ctx.tokens.accessToken,
    json: { raw },
  });
}
