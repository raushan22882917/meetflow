import { beforeEach, describe, expect, it, vi } from "vitest";

const mem = vi.hoisted(() => ({
  tasks: new Map<string, any>(),
  members: ["u1", "u2"],
  statusCalls: [] as [string, string][],
  reassigned: [] as [string, string][],
  dispatched: [] as { name: string; data: any }[],
  audits: [] as { action: string; meta: any }[],
  notified: [] as string[],
  created: [] as any[],
}));

vi.mock("@/lib/db", () => ({
  db: {
    task: {
      findFirst: async ({ where }: any) => { const t = mem.tasks.get(where.id); return t && t.workspaceId === where.workspaceId ? t : null; },
      findUnique: async ({ where }: any) => mem.tasks.get(where.id) ?? null,
      findUniqueOrThrow: async ({ where }: any) => ({ ...mem.tasks.get(where.id), meeting: null, links: [] }),
      update: async ({ where, data }: any) => { const t = mem.tasks.get(where.id); Object.assign(t, data); return t; },
      create: async ({ data }: any) => { mem.created.push(data); mem.tasks.set(data.id, data); return data; },
    },
    membership: { findMany: async ({ where }: any) => mem.members.filter((id) => where.userId.in.includes(id)).map((userId) => ({ userId })) },
    meeting: { findFirst: async () => null, findUnique: async () => null },
    user: { findUnique: async ({ where }: any) => (mem.members.includes(where.id) ? { id: where.id } : null) },
    taskDatabase: { findUnique: async () => ({ statuses: [{ id: "TODO", name: "To do", color: "gray", group: "TODO" }, { id: "IN_PROGRESS", name: "In progress", color: "blue", group: "IN_PROGRESS" }, { id: "blocked", name: "Blocked", color: "red", group: "IN_PROGRESS" }, { id: "DONE", name: "Done", color: "green", group: "DONE" }], tags: [{ id: "t1", name: "Bug", color: "red" }] }) },
    taskProperty: { findMany: async () => [
      { id: "pts", name: "Points", type: "number", options: [], position: 0 },
      { id: "size", name: "Size", type: "select", options: [{ id: "s", name: "S", color: "gray" }], position: 1 },
      { id: "rev", name: "Reviewer", type: "person", options: [], position: 2 },
    ] },
  },
}));
vi.mock("@/lib/tasks", () => ({
  setStatus: async (id: string, s: string) => { mem.statusCalls.push([id, s]); mem.tasks.get(id).status = s; },
  approveTask: async (id: string) => { mem.statusCalls.push([id, "approve"]); },
  rejectTask: async (id: string) => { mem.statusCalls.push([id, "reject"]); },
  reassignTask: async (id: string, owner: string) => { mem.reassigned.push([id, owner]); mem.tasks.get(id).ownerId = owner; },
}));
vi.mock("@/lib/jobs", () => ({ dispatch: async (name: string, data: any) => { mem.dispatched.push({ name, data }); } }));
vi.mock("@/lib/audit", () => ({ audit: async (_w: string, _a: string, action: string, _e: string, _id: string, meta: any) => { mem.audits.push({ action, meta }); } }));
vi.mock("@/lib/notify-inbox", () => ({ notifyUser: async (o: any) => { mem.notified.push(o.userId); } }));
vi.mock("@/lib/projects", () => ({ ensureProject: async (_w: string, n: string) => n.trim() }));

import { applyTaskPatch, restoreSnapshots } from "@/lib/task-update";

const ctx = { workspaceId: "w1", userId: "u1" };
function task(p: Record<string, unknown> = {}) {
  const t = { id: "t1", workspaceId: "w1", title: "Ship it", status: "TODO", statusKey: null, ownerId: null, assigneeIds: [], tags: [], props: {}, parentId: null, due: null, startAt: null, needsReview: false, priority: "MEDIUM", project: null, recurrence: null, meetingId: null, ...p };
  mem.tasks.set(t.id as string, t);
  return t as any;
}

beforeEach(() => {
  mem.tasks.clear(); mem.statusCalls.length = 0; mem.reassigned.length = 0; mem.dispatched.length = 0; mem.audits.length = 0; mem.notified.length = 0; mem.created.length = 0;
});

describe("applyTaskPatch", () => {
  it("a custom status sets its group as the real status (so integrations see it)", async () => {
    const t = task();
    await applyTaskPatch(ctx, t, { statusKey: "blocked" });
    expect(mem.tasks.get("t1").statusKey).toBe("blocked");
    expect(mem.statusCalls).toEqual([["t1", "IN_PROGRESS"]]);
    const edit = mem.audits.find((a) => a.action === "task.edited");
    expect(edit?.meta.changes).toEqual([{ field: "status", from: "To do", to: "Blocked" }]);
  });
  it("switching between statuses in the same group doesn't touch the real status", async () => {
    const t = task({ status: "IN_PROGRESS" });
    await applyTaskPatch(ctx, t, { statusKey: "blocked" });
    expect(mem.statusCalls).toEqual([]);
  });
  it("rejects unknown statuses", async () => {
    await expect(applyTaskPatch(ctx, task(), { statusKey: "nope" })).rejects.toThrow("Unknown status");
  });
  it("first assignee becomes the owner, others are extra, non-members dropped, new people notified", async () => {
    const t = task();
    await applyTaskPatch(ctx, t, { assigneeIds: ["u2", "stranger", "u1"] });
    expect(mem.reassigned).toEqual([["t1", "u2"]]);
    expect(mem.tasks.get("t1").assigneeIds).toEqual(["u1"]);
    expect(mem.notified).toEqual(["u2"]); // not the actor themself
  });
  it("clearing assignees clears the owner", async () => {
    const t = task({ ownerId: "u1" });
    await applyTaskPatch(ctx, t, { assigneeIds: [] });
    expect(mem.tasks.get("t1").ownerId).toBeNull();
  });
  it("custom properties are coerced, merged and validated", async () => {
    const t = task({ props: { pts: 1, size: "s" } });
    await applyTaskPatch(ctx, t, { props: { pts: "8", rev: ["u2", "ghost"], unknown: "x" } });
    expect(mem.tasks.get("t1").props).toEqual({ pts: 8, size: "s", rev: ["u2"] });
    await applyTaskPatch(ctx, mem.tasks.get("t1"), { props: { size: "zz" } });
    expect(mem.tasks.get("t1").props.size).toBeNull();
  });
  it("keeps only known tags", async () => {
    await applyTaskPatch(ctx, task(), { tags: ["t1", "made-up"] });
    expect(mem.tasks.get("t1").tags).toEqual(["t1"]);
  });
  it("dates: all-day vs with a time, clearing due clears the range", async () => {
    const t = task();
    await applyTaskPatch(ctx, t, { due: "2026-11-20" });
    expect(mem.tasks.get("t1").due.toISOString()).toBe("2026-11-20T17:00:00.000Z");
    expect(mem.tasks.get("t1").dueHasTime).toBe(false);
    await applyTaskPatch(ctx, mem.tasks.get("t1"), { due: "2026-11-20T09:30:00.000Z" });
    expect(mem.tasks.get("t1").dueHasTime).toBe(true);
    await applyTaskPatch(ctx, mem.tasks.get("t1"), { due: null });
    expect(mem.tasks.get("t1").startAt).toBeNull();
  });
  it("refuses sub-task loops", async () => {
    task({ id: "a" });
    mem.tasks.set("b", { ...mem.tasks.get("a"), id: "b", parentId: "a" });
    await expect(applyTaskPatch(ctx, mem.tasks.get("a"), { parentId: "b" })).rejects.toThrow("loop");
    await expect(applyTaskPatch(ctx, mem.tasks.get("a"), { parentId: "a" })).rejects.toThrow("own sub-task");
  });
  it("the page body also becomes the plain description, without spamming the activity log", async () => {
    await applyTaskPatch(ctx, task(), { body: [{ id: "b1", type: "h2", text: "Plan" }, { id: "b2", type: "bullet", text: "Call finance" }] });
    expect(mem.tasks.get("t1").description).toBe("## Plan\n\n- Call finance");
    expect(mem.audits).toEqual([]);
    expect(mem.dispatched).toEqual([]);
  });
  it("tells integrations about edited fields", async () => {
    await applyTaskPatch(ctx, task(), { title: "Ship it now", priority: "HIGH" });
    expect(mem.dispatched).toEqual([{ name: "task/updated", data: { taskId: "t1", fields: ["title", "priority"] } }]);
  });
});

describe("restoreSnapshots (undo delete)", () => {
  it("re-creates deleted tasks with their dates, skipping other workspaces and ids that exist", async () => {
    task({ id: "exists" });
    const n = await restoreSnapshots("w1", [
      { id: "gone", workspaceId: "w1", title: "Back", due: "2026-11-20T17:00:00.000Z", createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "x", body: null, ownerId: "u9" },
      { id: "exists", workspaceId: "w1", title: "Dup" },
      { id: "other", workspaceId: "w2", title: "Not mine" },
    ]);
    expect(n).toBe(1);
    expect(mem.created[0].due).toBeInstanceOf(Date);
    expect(mem.created[0].updatedAt).toBeUndefined();
    expect(mem.created[0].ownerId).toBeNull(); // that user is gone
  });
});
