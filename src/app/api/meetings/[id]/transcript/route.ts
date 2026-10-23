import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { decrypt, encrypt } from "@/lib/crypto";
import { audit } from "@/lib/audit";

const body = z.union([
  z.object({ edits: z.array(z.object({ idx: z.number().int().min(0), text: z.string().min(1).max(20000) })).min(1).max(200) }),
  z.object({ renameSpeaker: z.object({ from: z.string().min(1).max(80), to: z.string().min(1).max(80) }) }),
]);

/** Fix a mis-heard line or give "Speaker 2" a real name. Re-run extraction afterwards to refresh tasks. */
export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, include: { transcript: { select: { id: true } } } });
  if (!m?.transcript) throw new HttpError(404, "No transcript");
  const b = body.parse(await req.json());
  const tid = m.transcript.id;
  let changed = 0;
  if ("edits" in b) {
    for (const e of b.edits) changed += (await db.transcriptSegment.updateMany({ where: { transcriptId: tid, idx: e.idx }, data: { textEnc: encrypt(e.text.trim()) } })).count;
  } else changed = (await db.transcriptSegment.updateMany({ where: { transcriptId: tid, speaker: b.renameSpeaker.from }, data: { speaker: b.renameSpeaker.to.trim() } })).count;
  const rows = await db.transcriptSegment.findMany({ where: { transcriptId: tid }, orderBy: { idx: "asc" } });
  await db.transcript.update({ where: { id: tid }, data: { fullTextEnc: encrypt(rows.map((r) => `${r.speaker}: ${decrypt(r.textEnc)}`).join("\n")) } });
  await audit(ctx.workspace.id, ctx.user.id, "transcript.edited", "meeting", m.id, { changed });
  return { ok: true, changed };
});
