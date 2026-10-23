import { db } from "./db";
import { dispatch } from "./jobs";
import { audit } from "./audit";
import type { TaskStatus } from "@prisma/client";
import { isRule, nextDue } from "./recurrence";
import { runAutomations } from "./automations";

/** Shared task mutations used by the web UI, Slack/Teams buttons, WhatsApp replies, and PM webhooks. */
export type Via = "web" | "slack" | "teams" | "whatsapp" | "email";

export async function approveTask(taskId: string, actorId: string | null) {
  const t = await db.task.update({ where: { id: taskId }, data: { status: "TODO", needsReview: false } });
  await dispatch("task/approved", { taskId });
  await dispatch("webhook/emit", { workspaceId: t.workspaceId, event: "task.created", taskId });
  await audit(t.workspaceId, actorId, "task.approved", "task", taskId);
  await runAutomations(t.workspaceId, "task.created", { taskId }).catch((e) => console.warn("[automations]", e.message));
  return t;
}

export async function rejectTask(taskId: string, actorId: string | null) {
  const t = await db.task.update({ where: { id: taskId }, data: { status: "REJECTED" } });
  await audit(t.workspaceId, actorId, "task.rejected", "task", taskId);
  return t;
}

export async function setStatus(taskId: string, status: TaskStatus, actorId: string | null, via: Via = "web") {
  const t = await db.task.update({
    where: { id: taskId },
    data: { status, completedAt: status === "DONE" ? new Date() : null, snoozedUntil: null },
  });
  if (status === "DONE" && t.recurrence && isRule(t.recurrence)) await spawnNext(t.id);
  await dispatch("task/updated", { taskId, fields: ["status"] });
  await dispatch("webhook/emit", { workspaceId: t.workspaceId, event: status === "DONE" ? "task.completed" : "task.updated", taskId });
  await audit(t.workspaceId, actorId, "task.status", "task", taskId, { status, via });
  return t;
}

export const completeTask = (id: string, actor: string | null, via: Via) => setStatus(id, "DONE", actor, via);

export async function snoozeTask(taskId: string, hours: number, actorId: string | null, via: Via = "web") {
  const t = await db.task.update({ where: { id: taskId }, data: { snoozedUntil: new Date(Date.now() + hours * 3600_000) } });
  await audit(t.workspaceId, actorId, "task.snoozed", "task", taskId, { hours, via });
  return t;
}

export async function reassignTask(taskId: string, ownerId: string, actorId: string | null, via: Via = "web") {
  const m = await db.task.findUnique({ where: { id: taskId } });
  if (!m) throw new Error("Task not found");
  const member = await db.membership.findFirst({ where: { workspaceId: m.workspaceId, userId: ownerId }, include: { user: true } });
  if (!member) throw new Error("User is not a workspace member");
  const t = await db.task.update({
    where: { id: taskId },
    data: { ownerId, ownerName: member.user.name, ownerEmail: member.user.email, needsReview: false },
  });
  await dispatch("task/updated", { taskId, fields: ["owner"] });
  await dispatch("webhook/emit", { workspaceId: t.workspaceId, event: "task.updated", taskId });
  await audit(t.workspaceId, actorId, "task.reassigned", "task", taskId, { ownerId, via });
  return t;
}

/** Recurring task finished: create the next occurrence once (idempotent per completed task). */
export async function spawnNext(taskId: string) {
  const t = await db.task.findUnique({ where: { id: taskId } });
  if (!t || !t.recurrence || !isRule(t.recurrence)) return null;
  if (await db.task.findFirst({ where: { recurringFromId: t.id }, select: { id: true } })) return null;
  const next = await db.task.create({
    data: {
      workspaceId: t.workspaceId, meetingId: t.meetingId, title: t.title, description: t.description, status: "TODO", priority: t.priority,
      ownerId: t.ownerId, ownerName: t.ownerName, ownerEmail: t.ownerEmail, due: nextDue(t.due, t.recurrence), confidence: 1, needsReview: false,
      project: t.project, recurrence: t.recurrence, recurringFromId: t.id,
    },
  });
  await dispatch("task/approved", { taskId: next.id });
  await audit(t.workspaceId, null, "task.recurred", "task", next.id, { from: t.id });
  return next;
}
