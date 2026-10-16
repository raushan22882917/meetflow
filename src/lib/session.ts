import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import type { Role } from "@prisma/client";
import { authOptions } from "./auth";
import { db } from "./db";
import { hasRole, HttpError } from "./rbac";

export const WS_COOKIE = "af_ws";

export type Ctx = {
  user: { id: string; name: string | null; email: string | null; timezone: string; emailVerified: boolean };
  workspace: { id: string; name: string; plan: "FREE" | "PRO" | "BUSINESS"; settings: unknown };
  role: Role;
};

/** Accept any pending invites for this user's email. */
async function acceptInvites(userId: string, email: string | null) {
  if (!email) return;
  const invites = await db.invite.findMany({ where: { email: email.toLowerCase() } });
  for (const inv of invites) {
    await db.membership.upsert({
      where: { workspaceId_userId: { workspaceId: inv.workspaceId, userId } },
      update: {},
      create: { workspaceId: inv.workspaceId, userId, role: inv.role },
    });
    await db.invite.delete({ where: { id: inv.id } });
  }
}

/** Returns the signed-in user + active workspace, or null. */
export async function getCtx(): Promise<Ctx | null> {
  const session = await getServerSession(authOptions);
  const uid = (session?.user as { id?: string } | undefined)?.id;
  if (!uid) return null;
  const user = await db.user.findUnique({ where: { id: uid } });
  if (!user) return null;
  let memberships = await db.membership.findMany({ where: { userId: uid }, include: { workspace: true } });
  if (memberships.length === 0) {
    if (user.emailVerified) await acceptInvites(uid, user.email); // unverified signups must not inherit invites sent to someone else's address
    memberships = await db.membership.findMany({ where: { userId: uid }, include: { workspace: true } });
  }
  if (memberships.length === 0) return null;
  const wanted = cookies().get(WS_COOKIE)?.value;
  const m = memberships.find((x) => x.workspaceId === wanted) ?? memberships[0];
  return {
    user: { id: user.id, name: user.name, email: user.email, timezone: user.timezone, emailVerified: !!user.emailVerified },
    workspace: { id: m.workspace.id, name: m.workspace.name, plan: m.workspace.plan, settings: m.workspace.settings },
    role: m.role,
  };
}

/** For server components/pages: redirect to login/onboarding when missing. */
export async function requireCtx(min: Role = "VIEWER"): Promise<Ctx> {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  const ctx = await getCtx();
  if (!ctx) redirect("/onboarding");
  if (!hasRole(ctx.role, min)) redirect("/dashboard");
  return ctx;
}

/** For API routes: throws HttpError. */
export async function apiCtx(min: Role = "VIEWER"): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new HttpError(401, "Unauthorized");
  if (!hasRole(ctx.role, min)) throw new HttpError(403, "Forbidden");
  return ctx;
}
