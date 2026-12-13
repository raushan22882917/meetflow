import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { decrypt } from "@/lib/crypto";

/** The lines of a meeting that is still going, after sequence number `after` (poll every couple of seconds). */
export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await apiCtx("VIEWER");
  const { id } = await params;
  const m = await db.meeting.findFirst({ where: { id, workspaceId: ctx.workspace.id }, select: { id: true, status: true } });
  if (!m) throw new HttpError(404, "Not found");
  const after = Math.max(-1, Number(new URL(req.url).searchParams.get("after") ?? -1) || -1);
  const rows = m.status === "RECORDING" ? await db.liveLine.findMany({ where: { meetingId: m.id, seq: { gt: after } }, orderBy: { seq: "asc" }, take: 200 }) : [];
  return { status: m.status, lines: rows.map((r) => ({ seq: r.seq, speaker: r.speaker, text: decrypt(r.textEnc), at: r.at })) };
});
export const dynamic = "force-dynamic";
