import { db } from "./db";
import { encrypt, decrypt } from "./crypto";
import { HttpError } from "./rbac";

const envEmail = () => (process.env.BOT_ACCOUNT_EMAIL ?? "").trim().toLowerCase();

/** The bot's Google email for a workspace: the one set in Settings, else the server default. */
export async function botEmailFor(workspaceId: string): Promise<string> {
  const a = await db.botAccount.findUnique({ where: { workspaceId }, select: { email: true } });
  return a?.email ?? envEmail();
}

/** Browser session the worker signs in with: the workspace's own, else the server default (GOOGLE_STORAGE_STATE_B64 on the worker). */
export async function botStateFor(workspaceId: string): Promise<unknown | undefined> {
  const a = await db.botAccount.findUnique({ where: { workspaceId }, select: { state: true } });
  return a ? JSON.parse(decrypt(a.state)) : undefined;
}

/** Accepts the file the sign-in script writes (base64 of the JSON) or the JSON itself, and checks it really holds a Google login. */
export function parseState(raw: string): { cookies: { name: string; domain: string }[] } {
  const t = raw.trim();
  let json: string;
  try { json = t.startsWith("{") ? t : Buffer.from(t, "base64").toString("utf8"); } catch { throw new HttpError(400, "That file isn't a saved Google sign-in."); }
  let state: { cookies?: { name: string; domain: string }[] };
  try { state = JSON.parse(json); } catch { throw new HttpError(400, "That file isn't a saved Google sign-in. Use the google-state.b64 file the script wrote."); }
  const ok = (state.cookies ?? []).some((c) => /google\.com$/.test(c.domain) && ["SID", "__Secure-1PSID", "__Secure-3PSID", "SAPISID"].includes(c.name));
  if (!ok) throw new HttpError(400, "That session isn't signed in to Google. Run the sign-in script again and finish logging in before closing the window.");
  return state as { cookies: { name: string; domain: string }[] };
}

export async function saveBotAccount(workspaceId: string, email: string, raw: string) {
  const state = parseState(raw);
  const e = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new HttpError(400, "Enter the bot's Google email address.");
  await db.botAccount.upsert({ where: { workspaceId }, create: { workspaceId, email: e, state: encrypt(JSON.stringify(state)) }, update: { email: e, state: encrypt(JSON.stringify(state)) } });
}
