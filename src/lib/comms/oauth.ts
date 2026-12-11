import { api, env } from "../integrations/http";
import type { OAuthProvider } from "../integrations/oauth";

const googleCal: OAuthProvider = {
  kind: "CALENDAR",
  // Full calendar + Meet + FreeBusy access so MeetFlow can check availability and create/reschedule/cancel meetings.
  authUrl: (state, redirectUri) =>
    `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly",
      access_type: "offline",
      prompt: "consent",
      state,
    })}`,
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://oauth2.googleapis.com/token", { form: { code: params.get("code")!, client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), redirect_uri: redirectUri, grant_type: "authorization_code" } });
    return { tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 }, config: { scope: String(t.scope ?? "") } };
  },
};

/** Send-only Gmail. Drive is a separate connection (googleDrive) so the browser never holds a token that can send mail. */
const googleWorkspace: OAuthProvider = {
  kind: "COMMS",
  authUrl: (state, redirectUri) =>
    `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/gmail.send",
      access_type: "offline",
      prompt: "consent",
      state,
    })}`,
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://oauth2.googleapis.com/token", { form: { code: params.get("code")!, client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), redirect_uri: redirectUri, grant_type: "authorization_code" } });
    return { tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 }, config: { scope: String(t.scope ?? "") } };
  },
};

/** Drive limited to files the user picks with Google's file picker (drive.file). */
const googleDrive: OAuthProvider = {
  kind: "COMMS",
  authUrl: (state, redirectUri) =>
    `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/drive.file",
      access_type: "offline",
      prompt: "consent",
      state,
    })}`,
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, "https://oauth2.googleapis.com/token", { form: { code: params.get("code")!, client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), redirect_uri: redirectUri, grant_type: "authorization_code" } });
    return { tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 }, config: { scope: String(t.scope ?? "") } };
  },
};

const tenant = () => process.env.AZURE_AD_TENANT_ID ?? "common";
const outlookCal: OAuthProvider = {
  kind: "CALENDAR",
  authUrl: (state, redirectUri) =>
    `https://login.microsoftonline.com/${tenant()}/oauth2/v2.0/authorize?${new URLSearchParams({ client_id: env("AZURE_AD_CLIENT_ID"), redirect_uri: redirectUri, response_type: "code", scope: "offline_access Calendars.Read", state })}`,
  async exchangeCode(params, redirectUri, f = fetch) {
    const t = await api(f, `https://login.microsoftonline.com/${tenant()}/oauth2/v2.0/token`, { form: { code: params.get("code")!, client_id: env("AZURE_AD_CLIENT_ID"), client_secret: env("AZURE_AD_CLIENT_SECRET"), redirect_uri: redirectUri, grant_type: "authorization_code", scope: "offline_access Calendars.Read" } });
    return { tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 } };
  },
};

export const commsOAuth: Record<string, OAuthProvider> = {
  "google-calendar": googleCal,
  "google-workspace": googleWorkspace,
  "google-drive": googleDrive,
  "outlook-calendar": outlookCal,
  slack: {
    kind: "COMMS",
    authUrl(state, redirectUri) {
      const q = new URLSearchParams({
        client_id: env("SLACK_CLIENT_ID"),
        scope: "chat:write,chat:write.public,im:write,users:read,users:read.email,channels:read,groups:read",
        redirect_uri: redirectUri,
        state,
      });
      return `https://slack.com/oauth/v2/authorize?${q}`;
    },
    async exchangeCode(params, redirectUri, f = fetch) {
      const r = await api<any>(f, "https://slack.com/api/oauth.v2.access", {
        form: { client_id: env("SLACK_CLIENT_ID"), client_secret: env("SLACK_CLIENT_SECRET"), code: params.get("code")!, redirect_uri: redirectUri },
      });
      if (!r.ok) throw new Error(`Slack OAuth: ${r.error}`);
      return { tokens: { accessToken: r.access_token }, config: { teamId: r.team?.id, teamName: r.team?.name } };
    },
  },
};
