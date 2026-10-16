import { handler } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { createTask, taskCreateSchema } from "@/lib/service";

// Manual task creation from the web app (no meeting or external tool needed).
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const input = taskCreateSchema.parse(await req.json());
  const task = await createTask({ workspaceId: ctx.workspace.id, plan: ctx.workspace.plan, keyId: "web", scopes: [], actorId: ctx.user.id }, input);
  return { ok: true, id: task.id };
});
