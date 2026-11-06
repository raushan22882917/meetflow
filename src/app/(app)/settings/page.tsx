import { claudeModel } from "@/lib/ai/claude";
import { db } from "@/lib/db";
import { botProvider } from "@/lib/bot";
import { aiProvider } from "@/lib/ai/extract";
import { sttProvider } from "@/lib/stt";
import { emailTransport } from "@/lib/comms/email";
import { requireCtx } from "@/lib/session";
import { parseSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { botEmailFor } from "@/lib/bot-account";
import { SettingsNav } from "./settings-nav";
import { SettingsForm } from "./settings-form";
import { Settings as HeaderIcon } from "lucide-react";

export default async function Settings() {
  const ctx = await requireCtx();
  const since = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const used = await db.meeting.aggregate({ where: { workspaceId: ctx.workspace.id, createdAt: { gte: since } }, _sum: { aiTokens: true }, _count: true });
  const cal = await db.integration.findFirst({ where: { workspaceId: ctx.workspace.id, provider: "google-calendar" }, select: { config: true } });
  const calScope = String((cal?.config as { scope?: string } | null)?.scope ?? "");
  const botAccess = { email: (await botEmailFor(ctx.workspace.id)) || null, own: !!(await db.botAccount.findUnique({ where: { workspaceId: ctx.workspace.id }, select: { workspaceId: true } })), calendar: !!cal, canInvite: calScope.includes("calendar.events") };
  const me = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Settings" sub="Reminders, languages, auto-approve and data retention." />
      <div className="flex gap-8">
        <SettingsNav />
        <SettingsForm botAccess={botAccess} ai={{ provider: aiProvider(), model: aiProvider() === "sarvam" ? process.env.SARVAM_MODEL || "sarvam-105b" : claudeModel(), stt: sttProvider(), bot: botProvider(), email: emailTransport(), tokens: used._sum.aiTokens ?? 0, meetings: used._count }} me={{ timezone: me.timezone, phone: me.phone ?? "" }} initial={parseSettings(ctx.workspace.settings)} isAdmin={ctx.role === "ADMIN"} plan={ctx.workspace.plan} />
      </div>
    </>
  );
}
