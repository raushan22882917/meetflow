import type { Integration, TaskStatus } from "@prisma/client";
import { db } from "../db";
import { getAdapter } from "./registry";
import { adapterCtx } from "./store";
import type { PmStatus, TaskInput } from "./types";
import { audit } from "../audit";
import { parseSettings } from "../settings";
import { dispatch } from "../jobs";

const toTaskStatus = (s: PmStatus): TaskStatus => (s === "DONE" ? "DONE" : s === "IN_PROGRESS" ? "IN_PROGRESS" : "TODO");
const toPmStatus = (s: TaskStatus): PmStatus => (s === "DONE" ? "DONE" : s === "IN_PROGRESS" ? "IN_PROGRESS" : "TODO");

export async function defaultPmIntegration(workspaceId: string, preferred?: string | null): Promise<Integration | null> {
  const all = await db.integration.findMany({ where: { workspaceId, kind: "PM" } });
  return all.find((i) => i.provider === preferred) ?? all.find((i) => i.isDefault) ?? all[0] ?? null;
}

/** Notemaker member → external user id, auto-mapping by email on first use. */
async function externalUserId(i: Integration, userId: string | null, email: string | null): Promise<string | null> {
  if (!userId) return null;
  const m = await db.membership.findFirst({ where: { workspaceId: i.workspaceId, userId } });
  const known = (m?.externalIds as Record<string, string> | undefined)?.[i.provider];
  if (known) return known;
  if (!email || !m) return null;
  const adapter = getAdapter(i.provider);
  try {
    const users = await adapter.listUsers(await adapterCtx(i, adapter));
    const hit = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) {
      await db.membership.update({ where: { id: m.id }, data: { externalIds: { ...(m.externalIds as object), [i.provider]: hit.id } } });
      return hit.id;
    }
  } catch (e) {
    console.warn("[sync] user auto-map failed", i.provider, (e as Error).message);
  }
  return null;
}

/** Create the task in the workspace's default PM tool (no-op when none is connected). */
export async function pushTaskToPm(taskId: string) {
  const task = await db.task.findUnique({ where: { id: taskId }, include: { meeting: true, owner: true, workspace: true, links: true } });
  if (!task || task.links.length) return null;
  const settings = parseSettings(task.workspace.settings);
  const i = await defaultPmIntegration(task.workspaceId, settings.defaultPmProvider);
  if (!i) return null;
  const adapter = getAdapter(i.provider);
  const cfg = i.config as Record<string, any>;
  // `task.project` is a free-text label; only use it as the external project when it matches one by id or name.
  let labelProject: string | null = null;
  if (task.project) {
    try {
      const all = await adapter.listProjects(await adapterCtx(i, adapter));
      const q = task.project.trim().toLowerCase();
      labelProject = all.find((p) => p.id === task.project || p.name.toLowerCase() === q)?.id ?? null;
    } catch {
      labelProject = null;
    }
  }
  const projectId = labelProject ?? cfg.projectByMeetingType?.[task.meeting?.type ?? "general"] ?? cfg.defaultProject ?? null;
  const input: TaskInput = {
    title: task.title,
    description: [task.description, task.sourceQuote && `“${task.sourceQuote}”`].filter(Boolean).join("\n\n") || null,
    ownerExternalId: await externalUserId(i, task.ownerId, task.owner?.email ?? task.ownerEmail),
    ownerEmail: task.owner?.email ?? task.ownerEmail,
    due: task.due,
    priority: task.priority,
    projectId,
    sourceUrl: task.meetingId ? `${process.env.APP_URL}/meetings/${task.meetingId}` : null,
  };
  const ctx = await adapterCtx(i, adapter);
  const { externalId, url } = await adapter.createTask(ctx, input);
  await db.externalTaskLink.create({ data: { taskId, provider: i.provider, externalId, url, lastSyncedStatus: "TODO" } });
  await db.task.update({ where: { id: taskId }, data: { externalRefs: { ...(task.externalRefs as object), [i.provider]: externalId } } });
  await audit(task.workspaceId, null, "task.pushed", "task", taskId, { provider: i.provider, externalId });
  return { provider: i.provider, externalId, url };
}

/** Push local edits (status/owner/due/priority/title) to every linked tool. */
export async function pushTaskUpdate(taskId: string) {
  const task = await db.task.findUnique({ where: { id: taskId }, include: { links: true, owner: true } });
  if (!task) return;
  // Never reached the tool (it failed earlier, or no project was chosen yet): create it now instead of dropping the edit.
  if (!task.links.length) {
    if (task.status === "TODO" || task.status === "IN_PROGRESS") await pushTaskToPm(taskId);
    return;
  }
  for (const link of task.links) {
    try {
      const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId: task.workspaceId, provider: link.provider } } });
      if (!i) continue;
      const adapter = getAdapter(i.provider);
      const status = toPmStatus(task.status);
      await adapter.updateTask(await adapterCtx(i, adapter), link.externalId, {
        title: task.title,
        priority: task.priority,
        due: task.due,
        ownerExternalId: await externalUserId(i, task.ownerId, task.owner?.email ?? null),
        status,
      });
      await db.externalTaskLink.update({ where: { id: link.id }, data: { lastSyncedStatus: status } });
    } catch (e) {
      console.warn("[sync] update failed", link.provider, (e as Error).message);
    }
  }
}

/** Inbound: external tool says this item changed status. Marks done in Notemaker and stops reminders. */
export async function applyExternalStatus(provider: string, externalId: string, status: PmStatus) {
  const link = await db.externalTaskLink.findUnique({ where: { provider_externalId: { provider, externalId } }, include: { task: true } });
  if (!link) return false;
  if (link.lastSyncedStatus === status) return false; // echo of our own update
  const next = toTaskStatus(status);
  await db.externalTaskLink.update({ where: { id: link.id }, data: { lastSyncedStatus: status } });
  if (link.task.status === next || link.task.status === "REJECTED") return false;
  await db.task.update({ where: { id: link.taskId }, data: { status: next, completedAt: next === "DONE" ? new Date() : null } });
  await dispatch("webhook/emit", { workspaceId: link.task.workspaceId, event: next === "DONE" ? "task.completed" : "task.updated", taskId: link.taskId });
  await audit(link.task.workspaceId, null, "task.synced_from_pm", "task", link.taskId, { provider, status });
  return true;
}

/** After connecting a PM tool, pick its only project/database automatically so syncing works with zero setup. */
export async function autoSelectProject(workspaceId: string, provider: string) {
  const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider } } });
  if (!i || i.kind !== "PM") return;
  const cfg = (i.config ?? {}) as Record<string, any>;
  if (cfg.defaultProject) return;
  try {
    const adapter = getAdapter(provider);
    const projects = await adapter.listProjects(await adapterCtx(i, adapter));
    if (projects.length !== 1) return;
    await db.integration.update({ where: { id: i.id }, data: { config: { ...cfg, defaultProject: projects[0].id } as never } });
  } catch (e) {
    console.warn("[sync] auto-select project failed", provider, (e as Error).message);
  }
}

/** Push open tasks that were created before the tool was ready (e.g. no database chosen yet). */
export async function backfillUnsynced(workspaceId: string, olderThanMin = 0) {
  const tasks = await db.task.findMany({
    where: { workspaceId, status: { in: ["TODO", "IN_PROGRESS"] }, links: { none: {} }, updatedAt: { lt: new Date(Date.now() - olderThanMin * 60_000) } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  for (const t of tasks) await dispatch("task/approved", { taskId: t.id });
  return tasks.length;
}
