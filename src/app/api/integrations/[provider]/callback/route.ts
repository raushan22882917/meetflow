import { syncCalendars } from "@/lib/calendar";
import { autoSelectProject, backfillUnsynced } from "@/lib/integrations/sync";
import { NextResponse } from "next/server";
import { apiCtx } from "@/lib/session";
import { decrypt } from "@/lib/crypto";
import { getOAuthProvider } from "@/lib/integrations/oauth";
import { isEnabled } from "@/lib/integrations/enabled";
import { saveIntegration } from "@/lib/integrations/store";
import { assertIntegrationQuota } from "@/lib/billing";
import { audit } from "@/lib/audit";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

export const GET = handler(async (req: Request, { params }: { params: { provider: string } }) => {
  const ctx = await apiCtx("ADMIN");
  const url = new URL(req.url);
  let fromOnboarding = false;
  try { fromOnboarding = JSON.parse(decrypt(url.searchParams.get("state") ?? "")).from === "onboarding"; } catch { /* validated below */ }
  const stepFor = (provider: string) => (provider === "google-calendar" ? 1 : ["slack", "teams", "discord", "gchat", "telegram", "whatsapp"].includes(provider) ? 3 : 2);
  const back = (q: string) => NextResponse.redirect(fromOnboarding ? `${process.env.APP_URL}/onboarding?step=${stepFor(params.provider)}&${q}` : `${process.env.APP_URL}/integrations?${q}`);
  if (url.searchParams.get("error")) return back(`error=${encodeURIComponent(url.searchParams.get("error")!)}`);
  const p = isEnabled(params.provider) ? getOAuthProvider(params.provider) : null;
  if (!p) throw new HttpError(404, "Unknown provider");
  let st: { ws: string; uid: string; exp: number };
  try {
    st = JSON.parse(decrypt(url.searchParams.get("state") ?? ""));
  } catch {
    throw new HttpError(400, "Invalid state");
  }
  if (st.exp < Date.now() || st.ws !== ctx.workspace.id || st.uid !== ctx.user.id) throw new HttpError(400, "State mismatch or expired");
  await assertIntegrationQuota(ctx.workspace.id, ctx.workspace.plan, params.provider);
  const { tokens, config } = await p.exchangeCode(url.searchParams, `${process.env.APP_URL}/api/integrations/${params.provider}/callback`);
  await saveIntegration(ctx.workspace.id, params.provider, p.kind, tokens, config ?? {});
  await audit(ctx.workspace.id, ctx.user.id, "integration.connected", "integration", params.provider);
  if (p.kind === "CALENDAR") await syncCalendars(fetch, ctx.workspace.id).catch((e) => console.warn("[calendar] first sync failed", e.message));
  if (p.kind === "PM") {
    await autoSelectProject(ctx.workspace.id, params.provider);
    await backfillUnsynced(ctx.workspace.id).catch((e) => console.warn("[sync] backfill failed", e.message));
  }
  return back(`connected=${params.provider}`);
});
