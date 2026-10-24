import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { addDoc, assertKnowledgeRoom, forgetKnowledge, MAX_FILE_BYTES } from "@/lib/knowledge";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

export const GET = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  return { docs: await db.knowledgeDoc.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true, kind: true, sizeBytes: true, chars: true, createdAt: true }, orderBy: { createdAt: "desc" } }) };
});

/** Share a file with the bot (multipart, field "file"). */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const f = (await req.formData()).get("file");
  if (!(f instanceof File)) throw new HttpError(400, "Choose a file to upload.");
  if (f.size > MAX_FILE_BYTES) throw new HttpError(413, "That file is over 15 MB. Split it or export a smaller version.");
  await assertKnowledgeRoom(ctx.workspace.id, ctx.workspace.plan);
  const doc = await addDoc(ctx.workspace.id, ctx.user.id, f.name, Buffer.from(await f.arrayBuffer()));
  forgetKnowledge(ctx.workspace.id);
  await audit(ctx.workspace.id, ctx.user.id, "knowledge.added", "knowledge", doc.id, { name: doc.name });
  return { doc };
});
