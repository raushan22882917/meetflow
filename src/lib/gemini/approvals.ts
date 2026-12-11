import { db } from "../db";
import { HttpError } from "../rbac";
import { notifyUser } from "../notify-inbox";
import type { Prisma } from "@prisma/client";

/**
 * Second-person approval for voice actions that break policy. Requests are rows in the
 * audit log (append-only), and a request's state comes from the rows that point at it.
 */

const WINDOW_MS = 24 * 3600_000;
const ACTIONS = ["gemini.approval", "gemini.approval.decided", "gemini.approval.used"];

export type ApprovalMeta = { tool: string; hash: string; reasons: string[]; summary: string; requesterId: string; requesterEmail: string | null };
export type ApprovalState = "pending" | "approved" | "rejected" | "used" | "not_found";
export type Approval = { id: string; createdAt: Date; state: ApprovalState; note: string | null; decidedBy: string | null } & ApprovalMeta;

async function load(workspaceId: string, now = Date.now()): Promise<Approval[]> {
  const rows = await db.auditLog.findMany({
    where: { workspaceId, action: { in: ACTIONS }, createdAt: { gte: new Date(now - WINDOW_MS) } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const out: Approval[] = [];
  for (const r of rows.filter((x) => x.action === "gemini.approval")) {
    const mine = rows.filter((x) => x.entityId === r.id && x.action !== "gemini.approval");
    const used = mine.some((x) => x.action === "gemini.approval.used");
    const decided = mine.find((x) => x.action === "gemini.approval.decided");
    const dm = (decided?.meta ?? {}) as { decision?: string; note?: string };
    const state: ApprovalState = used ? "used" : decided ? (dm.decision === "approve" ? "approved" : "rejected") : "pending";
    out.push({ id: r.id, createdAt: r.createdAt, state, note: dm.note ?? null, decidedBy: decided?.actorId ?? null, ...(r.meta as unknown as ApprovalMeta) });
  }
  return out;
}

export async function getApproval(workspaceId: string, id: string): Promise<Approval | null> {
  return (await load(workspaceId)).find((a) => a.id === id) ?? null;
}

export async function listPendingApprovals(workspaceId: string) {
  return (await load(workspaceId)).filter((a) => a.state === "pending");
}

/** Admins other than the requester: the only people who can approve. */
export async function approverIds(workspaceId: string, requesterId: string): Promise<string[]> {
  const rows = await db.membership.findMany({ where: { workspaceId, role: "ADMIN", userId: { not: requesterId } }, select: { userId: true } });
  return rows.map((r) => r.userId);
}

/** Open a request, or return the one already waiting for the same action by the same person. */
export async function requestApproval(ctx: { workspaceId: string; userId: string; userEmail: string | null }, meta: Omit<ApprovalMeta, "requesterId" | "requesterEmail">, approvers: string[]) {
  const existing = (await load(ctx.workspaceId)).find((a) => a.state === "pending" && a.hash === meta.hash && a.requesterId === ctx.userId);
  if (existing) return { id: existing.id, reused: true };
  const row = await db.auditLog.create({
    data: { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "gemini.approval", entity: "gemini", meta: { ...meta, requesterId: ctx.userId, requesterEmail: ctx.userEmail } as unknown as Prisma.InputJsonValue },
  });
  for (const userId of approvers) {
    await notifyUser({ workspaceId: ctx.workspaceId, userId, type: "system", text: `${ctx.userEmail ?? "A teammate"} asked by voice to: ${meta.summary} Needs approval: ${meta.reasons.join(" ")}`, href: "/approvals" }).catch(() => {});
  }
  return { id: row.id, reused: false };
}

export async function decideApproval(workspaceId: string, id: string, decision: "approve" | "reject", byUserId: string, note?: string) {
  const a = await getApproval(workspaceId, id);
  if (!a) throw new HttpError(404, "Approval request not found or expired");
  if (a.requesterId === byUserId) throw new HttpError(403, "A second person has to decide this. You cannot approve your own request.");
  if (a.state !== "pending") throw new HttpError(409, `This request is already ${a.state}`);
  await db.auditLog.create({ data: { workspaceId, actorId: byUserId, action: "gemini.approval.decided", entity: "gemini", entityId: id, meta: { decision, note: note ?? null } } });
  if (a.requesterId) {
    await notifyUser({ workspaceId, userId: a.requesterId, type: "system", text: `Your voice request was ${decision === "approve" ? "approved" : "rejected"}: ${a.summary}${note ? ` (${note})` : ""}`, href: "/dashboard" }).catch(() => {});
  }
  return { id, decision };
}

/** An approval works once. */
export async function markApprovalUsed(workspaceId: string, id: string, userId: string) {
  await db.auditLog.create({ data: { workspaceId, actorId: userId, action: "gemini.approval.used", entity: "gemini", entityId: id, meta: {} } });
}
