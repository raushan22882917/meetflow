import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import type { Role } from "@prisma/client";
import { authOptions } from "./auth";
import { db } from "./db";
import { hasRole, HttpError } from "./rbac";
import { lockedUserIds } from "./seat-lock";
import { launchUnlimited } from "./plans";

export const WS_COOKIE = "af_ws";

export type Ctx = {
  user: { id: string; name: string | null; email: string | null; timezone: string };
  workspace: { id: string; name: string; plan: "FREE" | "PRO" | "BUSINESS"; settings: unknown };
  role: Role;
  /** True when the workspace is over its plan's user limit and this person has no seat. */
  locked?: boolean;
};

/** Accept any pending invites for this user's email. */
async function acceptInvites(userId: string, email: string | null) {
  if (!email) return;
  const invites = await db.invite.findMany({ where: { email: email.toLowerCase() } });
  for (const inv of invites) {
    // The first page load fires several requests at once; skipDuplicates keeps the losers from failing.
    await db.membership.createMany({ data: [{ workspaceId: inv.workspaceId, userId, role: inv.role }], skipDuplicates: true });
    await db.invite.deleteMany({ where: { id: inv.id } });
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
    await acceptInvites(uid, user.email); // email verification isn't required, so invites are accepted on first sign-in
    memberships = await db.membership.findMany({ where: { userId: uid }, include: { workspace: true } });
  }
  if (memberships.length === 0) return null;
  const wanted = (await cookies()).get(WS_COOKIE)?.value;
  const m = memberships.find((x) => x.workspaceId === wanted) ?? memberships[0];
  let locked = false;
  if (m.workspace.plan === "FREE" && !launchUnlimited()) {
    const all = await db.membership.findMany({ where: { workspaceId: m.workspaceId }, select: { userId: true, role: true, createdAt: true } });
    locked = lockedUserIds("FREE", all).has(uid);
  }
  return {
    user: { id: user.id, name: user.name, email: user.email, timezone: user.timezone },
    workspace: { id: m.workspace.id, name: m.workspace.name, plan: m.workspace.plan, settings: m.workspace.settings },
    role: m.role,
    ...(locked ? { locked: true } : {}),
  };
}

/** For server components/pages: redirect to login/onboarding when missing. */
export async function requireCtx(min: Role = "VIEWER"): Promise<Ctx> {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  const ctx = await getCtx();
  if (!ctx) redirect("/onboarding");
  if (ctx.locked) redirect("/locked");
  if (!hasRole(ctx.role, min)) redirect("/dashboard");
  return ctx;
}

/** For API routes: throws HttpError. */
export async function apiCtx(min: Role = "VIEWER"): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new HttpError(401, "Unauthorized");
  if (ctx.locked) throw new HttpError(402, "This workspace has more people than the Free plan includes. Ask an admin to upgrade to restore access.");
  if (!hasRole(ctx.role, min)) throw new HttpError(403, "Forbidden");
  return ctx;
}
