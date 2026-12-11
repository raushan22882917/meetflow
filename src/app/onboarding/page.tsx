import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCtx } from "@/lib/session";
import { db } from "@/lib/db";
import { enabledCatalog } from "@/lib/integrations/enabled";
import { Wizard } from "./wizard";

// Only offer tools that sign in with OAuth here; webhook-style ones (Teams, Discord, ...) are set up on the Integrations page.
const OAUTH = ["google-calendar", "notion", "jira", "asana", "trello", "clickup", "linear", "github", "todoist", "monday", "slack"];

export default async function Onboarding(
  props: { searchParams: Promise<{ step?: string; connected?: string; error?: string }> }
) {
  const searchParams = await props.searchParams;
  if (!(await getServerSession(authOptions))) redirect("/login");
  const ctx = await getCtx();
  const connected = ctx ? (await db.integration.findMany({ where: { workspaceId: ctx.workspace.id }, select: { provider: true } })).map((i) => i.provider) : [];
  const tools = enabledCatalog()
    .filter((c) => OAUTH.includes(c.provider) && c.envKeys.every((k) => !!process.env[k]))
    .map((c) => ({ provider: c.provider, label: c.label, kind: c.kind, connected: connected.includes(c.provider) }));
  const step = Math.min(4, Math.max(0, Number(searchParams.step ?? (ctx ? 1 : 0)) || 0));
  return <Wizard hasWorkspace={!!ctx} workspaceName={ctx?.workspace.name} tools={tools} initialStep={ctx ? Math.max(step, 1) : 0} error={searchParams.error} />;
}
