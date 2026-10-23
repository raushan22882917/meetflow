import { requireCtx } from "@/lib/session";
import { db } from "@/lib/db";
import { Nav } from "@/components/nav";
import { TzSync } from "@/components/tz-sync";
import { Topbar } from "@/components/topbar";
import { AiDrawer } from "@/components/ai-drawer";
import { ToastHost } from "@/components/toast-host";
import { Shortcuts } from "@/components/shortcuts";
import { VerifyBanner } from "@/components/verify-banner";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const [pending, unread] = await Promise.all([
    db.task.count({ where: { workspaceId: ctx.workspace.id, status: "PENDING_REVIEW" } }),
    db.notification.count({ where: { userId: ctx.user.id, workspaceId: ctx.workspace.id, readAt: null } }),
  ]);
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <TzSync saved={ctx.user.timezone} />
      <Shortcuts />
      <Nav workspace={ctx.workspace.name} user={ctx.user.email ?? ctx.user.name ?? ""} pending={pending} unread={unread} plan={ctx.workspace.plan} />
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <Topbar user={ctx.user.email ?? ""} name={ctx.user.name ?? ctx.user.email ?? ""} unread={unread} />
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{!ctx.user.emailVerified && <VerifyBanner email={ctx.user.email ?? ""} />}{children}</main>
      </div>
      <AiDrawer />
      <ToastHost />
    </div>
  );
}
