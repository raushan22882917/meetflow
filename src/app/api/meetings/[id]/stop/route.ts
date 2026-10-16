import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { stopRecording } from "@/lib/bot";
import { audit } from "@/lib/audit";

/** "Stop recording & process": the bot leaves the call, then the recorded audio is transcribed and extracted. */
export const POST = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const r = await stopRecording(params.id, ctx.workspace.id);
  await audit(ctx.workspace.id, ctx.user.id, "bot.stop_requested", "meeting", params.id);
  return r;
});
