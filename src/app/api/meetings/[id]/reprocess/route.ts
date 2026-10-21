import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { dispatch } from "@/lib/jobs";
import { audit } from "@/lib/audit";

/** Re-run extraction on a saved transcript (after a failure, or after changing members/AI settings). */
export const POST = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, include: { transcript: { select: { id: true } } } });
  if (!m) throw new HttpError(404, "Not found");
  if (!m.transcript) throw new HttpError(409, "This meeting has no transcript to process");
  if (m.status === "RECORDING") throw new HttpError(409, "The meeting is still being recorded");
  await db.meeting.update({ where: { id: m.id }, data: { status: "PROCESSING", error: null } });
  await dispatch("meeting/process", { meetingId: m.id });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.reprocessed", "meeting", m.id);
  return { ok: true };
});
