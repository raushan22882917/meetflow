import { z } from "zod";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { HttpError } from "@/lib/rbac";
import { askMeetings } from "@/lib/ask";
import { assertAiQuota } from "@/lib/usage";
import { linkFor, clip } from "@/lib/discord";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

/** /notemaker ask in Discord: answers from the workspace's meetings. Counts toward the monthly AI questions like Ask in the app. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = z.object({ guildId: z.string().max(40), question: z.string().min(3).max(500) }).parse(await req.json());
  const link = await linkFor(b.guildId);
  if (!link) throw new HttpError(404, "This server is not linked yet. Use /notemaker link first.");
  await assertAiQuota(link.workspaceId, link.workspace.plan);
  const a = await askMeetings({ workspaceId: link.workspaceId, question: b.question });
  await audit(link.workspaceId, null, "ask.asked", "discord", b.guildId, { q: b.question.slice(0, 200) });
  return { answer: clip(a.answer), sources: a.sources.slice(0, 3).map((s) => ({ title: s.title })) };
});
