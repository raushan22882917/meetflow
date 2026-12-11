import { NextResponse } from "next/server";
import { apiCtx } from "@/lib/session";
import { encrypt } from "@/lib/crypto";
import { getOAuthProvider } from "@/lib/integrations/oauth";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

/** A member connects their own Google Calendar. Reuses the Google Calendar OAuth callback, marked as personal. */
export const GET = handler(async () => {
  const ctx = await apiCtx("MEMBER");
  const p = getOAuthProvider("google-calendar");
  if (!p || !process.env.GOOGLE_CLIENT_ID) throw new HttpError(503, "Google sign-in is not configured on this server.");
  const state = encrypt(JSON.stringify({ ws: ctx.workspace.id, uid: ctx.user.id, exp: Date.now() + 10 * 60_000, member: true }));
  return NextResponse.redirect(p.authUrl(state, `${process.env.APP_URL}/api/integrations/google-calendar/callback`));
});
