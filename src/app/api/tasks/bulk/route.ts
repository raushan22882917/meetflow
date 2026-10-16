import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { approveTask, reassignTask, rejectTask } from "@/lib/tasks";

const body = z.object({
  ids: z.array(z.string()).min(1).max(200),
  action: z.enum(["approve", "reject", "delete", "assign"]),
  ownerId: z.string().optional(),
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const { ids, action, ownerId } = body.parse(await req.json());
  const tasks = await db.task.findMany({ where: { id: { in: ids }, workspaceId: ctx.workspace.id } });
  for (const t of tasks) {
    if (action === "approve") await approveTask(t.id, ctx.user.id);
    else if (action === "reject") await rejectTask(t.id, ctx.user.id);
    else if (action === "delete") await db.task.delete({ where: { id: t.id } });
    else if (action === "assign" && ownerId) await reassignTask(t.id, ownerId, ctx.user.id);
  }
  return { ok: true, count: tasks.length };
});
