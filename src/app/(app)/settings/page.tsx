import { claudeModel } from "@/lib/ai/claude";
import { db } from "@/lib/db";
import { botProvider } from "@/lib/bot";
import { aiProvider } from "@/lib/ai/extract";
import { sttProvider } from "@/lib/stt";
import { emailTransport } from "@/lib/comms/email";
import { requireCtx } from "@/lib/session";
import { parseSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { SettingsNav } from "./settings-nav";
import { SettingsForm } from "./settings-form";

export default async function Settings() {
  const ctx = await requireCtx();
  const since = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const used = await db.meeting.aggregate({ where: { workspaceId: ctx.workspace.id, createdAt: { gte: since } }, _sum: { aiTokens: true }, _count: true });
  const me = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  return (
    <>
      <PageHeader title="Settings" sub="Reminders, languages, auto-approve and data retention." />
      <div className="flex gap-8">
        <SettingsNav />
        <SettingsForm ai={{ provider: aiProvider(), model: aiProvider() === "sarvam" ? process.env.SARVAM_MODEL || "sarvam-105b" : claudeModel(), stt: sttProvider(), bot: botProvider(), email: emailTransport(), tokens: used._sum.aiTokens ?? 0, meetings: used._count }} me={{ timezone: me.timezone, phone: me.phone ?? "" }} initial={parseSettings(ctx.workspace.settings)} isAdmin={ctx.role === "ADMIN"} plan={ctx.workspace.plan} />
      </div>
    </>
  );
}
