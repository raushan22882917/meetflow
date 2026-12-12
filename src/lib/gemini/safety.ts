import { createHmac, randomBytes, timingSafeEqual, createHash } from "crypto";
import { db } from "../db";
import type { Prisma } from "@prisma/client";

/**
 * Server-enforced confirmation for voice actions.
 *
 * The model can only run a write tool after it has first called it WITHOUT
 * `confirmed`, which returns a signed, short-lived, single-use token that is bound to
 * the exact tool, arguments, user and workspace. The execute call must send that token
 * back with identical arguments. A model that skips the read-back (or is talked into
 * it by a prompt injection) cannot mint the token itself.
 */

const TTL_MS = 5 * 60_000;
const devSecret = randomBytes(32).toString("hex"); // development only: tokens die with the process
const used = new Map<string, number>(); // fast path; the durable, cross-instance record is claimConfirmation()

/**
 * Signing secret. In production it must be configured: a random per-process fallback would make
 * tokens issued by one Cloud Run instance fail on another, so refuse to run without one.
 */
function secretKey(): string {
  const s = process.env.NEXTAUTH_SECRET || process.env.ENCRYPTION_KEY;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("NEXTAUTH_SECRET (or ENCRYPTION_KEY) must be set to sign voice confirmation tokens");
  return devSecret;
}

export type GateCtx = { workspaceId: string; userId: string };

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

export function argsHash(args: Record<string, unknown>) {
  const { confirmed: _c, confirmationToken: _t, approvalId: _a, ...rest } = args;
  return createHash("sha256").update(canonical(rest)).digest("hex").slice(0, 32);
}

const sign = (payload: string) => createHmac("sha256", secretKey()).update(payload).digest("base64url");

export function issueConfirmationToken(ctx: GateCtx, tool: string, args: Record<string, unknown>, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ t: tool, h: argsHash(args), w: ctx.workspaceId, u: ctx.userId, e: now + TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyConfirmationToken(ctx: GateCtx, tool: string, args: Record<string, unknown>, now = Date.now()): { ok: true; sig: string } | { ok: false; reason: string } {
  const token = typeof args.confirmationToken === "string" ? args.confirmationToken : "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return { ok: false, reason: "no confirmation token" };
  const good = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return { ok: false, reason: "invalid confirmation token" };
  let p: { t: string; h: string; w: string; u: string; e: number };
  try { p = JSON.parse(Buffer.from(payload, "base64url").toString()); } catch { return { ok: false, reason: "invalid confirmation token" }; }
  if (p.e < now) return { ok: false, reason: "confirmation expired" };
  if (p.t !== tool || p.w !== ctx.workspaceId || p.u !== ctx.userId) return { ok: false, reason: "confirmation was for a different action" };
  if (p.h !== argsHash(args)) return { ok: false, reason: "details changed since the read-back" };
  for (const [k, exp] of used) if (exp < now) used.delete(k);
  if (used.has(sig)) return { ok: false, reason: "confirmation already used" };
  used.set(sig, p.e);
  return { ok: true, sig };
}

/**
 * Durable single-use claim, shared by every instance. The audit-log row's primary key is derived
 * from the token signature, so a second claim fails on the unique key (atomic, no check-then-write race).
 */
export async function claimConfirmation(ctx: GateCtx, sig: string): Promise<boolean> {
  try {
    await db.auditLog.create({
      data: { id: `confirm:${sig}`, workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "gemini.confirm_used", entity: "gemini", entityId: sig, meta: {} },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns a response to hand back to the model when the action is not yet confirmed,
 * or null when the caller may go ahead and execute.
 */
export async function confirmGate(ctx: GateCtx, tool: string, args: Record<string, unknown>, summary: string) {
  if (args.confirmed === true) {
    const v = verifyConfirmationToken(ctx, tool, args);
    if (v.ok && (await claimConfirmation(ctx, v.sig))) return null;
    const reason = v.ok ? "confirmation already used" : v.reason;
    return {
      needsConfirmation: true,
      blocked: reason,
      summary,
      confirmationToken: issueConfirmationToken(ctx, tool, args),
      instruction: `Not executed (${reason}). Read the summary aloud, wait for the user to say yes, then call ${tool} again with the same arguments plus confirmed=true and this confirmationToken.`,
    };
  }
  return {
    needsConfirmation: true,
    summary,
    confirmationToken: issueConfirmationToken(ctx, tool, args),
    instruction: `Read the summary aloud and wait for the user to say yes. Then call ${tool} again with the same arguments plus confirmed=true and this confirmationToken.`,
  };
}

/* ---------- undo journal (stored in the audit log, so no schema change) ---------- */

export const UNDO_WINDOW_MS = 30 * 60_000;

export type UndoStep =
  | { kind: "delete_created_meeting"; meetingId: string; calendarEventId: string | null; title: string }
  | { kind: "restore_time"; meetingId: string; calendarEventId: string | null; title: string; prevStart: string; prevEnd: string }
  | { kind: "restore_meeting"; title: string; snapshot: Record<string, unknown>; start: string; end: string; attendees: string[] }
  | { kind: "delete_created_tasks"; taskIds: string[]; titles: string[] }
  | { kind: "void_ledger_entry"; entryId: string; summary: string };

export async function recordUndoable(ctx: GateCtx, tool: string, step: UndoStep) {
  // Written directly (not via audit()) because audit() swallows errors and a missing journal row means no undo.
  await db.auditLog.create({
    data: { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "gemini.undoable", entity: "gemini", entityId: tool, meta: { tool, step } as unknown as Prisma.InputJsonValue },
  });
}

/** The most recent action by this user that can still be undone, or null. */
export async function lastUndoable(ctx: GateCtx, now = Date.now()) {
  const since = new Date(now - UNDO_WINDOW_MS);
  const rows = await db.auditLog.findMany({
    where: { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: { in: ["gemini.undoable", "gemini.undone"] }, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const undone = new Set(rows.filter((r) => r.action === "gemini.undone").map((r) => String((r.meta as any)?.of)));
  const row = rows.find((r) => r.action === "gemini.undoable" && !undone.has(r.id));
  if (!row) return null;
  const meta = row.meta as unknown as { tool: string; step: UndoStep };
  return { id: row.id, tool: meta.tool, step: meta.step };
}

export async function markUndone(ctx: GateCtx, journalId: string) {
  await db.auditLog.create({ data: { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "gemini.undone", entity: "gemini", entityId: journalId, meta: { of: journalId } } });
}

export function describeUndo(step: UndoStep): string {
  switch (step.kind) {
    case "delete_created_meeting": return `Remove the meeting "${step.title}" you just created, and its calendar invite.`;
    case "restore_time": return `Move "${step.title}" back to its original time.`;
    case "restore_meeting": return `Bring back the cancelled meeting "${step.title}" and re-send the calendar invite.`;
    case "void_ledger_entry": return `Cancel the ledger entry just recorded. ${step.summary}`;
    case "delete_created_tasks": return `Delete the ${step.taskIds.length} task(s) just created: ${step.titles.map((t) => `"${t}"`).join("; ")}.`;
  }
}
