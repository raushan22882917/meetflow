import { NextResponse } from "next/server";
import { apiCtx } from "@/lib/session";
import { encrypt } from "@/lib/crypto";
import { getOAuthProvider } from "@/lib/integrations/oauth";
import { isEnabled } from "@/lib/integrations/enabled";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

export const GET = handler(async (req: Request, { params }: { params: { provider: string } }) => {
  const ctx = await apiCtx("ADMIN");
  const p = isEnabled(params.provider) ? getOAuthProvider(params.provider) : null;
  if (!p) throw new HttpError(404, "Unknown provider");
  const state = encrypt(JSON.stringify({ ws: ctx.workspace.id, uid: ctx.user.id, exp: Date.now() + 10 * 60_000, ...(new URL(req.url).searchParams.get("from") === "onboarding" ? { from: "onboarding" } : {}) }));
  return NextResponse.redirect(p.authUrl(state, `${process.env.APP_URL}/api/integrations/${params.provider}/callback`, { write: new URL(req.url).searchParams.get("mode") === "invite" }));
});
