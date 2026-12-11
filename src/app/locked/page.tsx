import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { db } from "@/lib/db";
import { PLANS } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Access paused" };

export default async function Locked() {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  if (!ctx.locked) redirect("/dashboard");
  const admins = await db.membership.findMany({ where: { workspaceId: ctx.workspace.id, role: "ADMIN" }, include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" }, take: 3 });
  const who = admins.map((a) => a.user.name || a.user.email).filter(Boolean).join(", ") || "your workspace admin";
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Your access is paused</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        The free launch period for <strong>{ctx.workspace.name}</strong> has ended. The Free plan includes {PLANS.FREE.seats} user, and this workspace has more people than that.
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        Ask <strong>{who}</strong> to upgrade to Team Pro. Your meetings, notes and tasks are kept, and access comes back as soon as the workspace upgrades.
      </p>
      <Link href="/api/auth/signout" className="mt-6 text-sm underline underline-offset-2">Sign out</Link>
    </main>
  );
}
