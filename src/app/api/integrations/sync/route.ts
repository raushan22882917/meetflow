import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { backfillUnsynced } from "@/lib/integrations/sync";
import { pollSweep } from "@/lib/integrations/poll";

/** "Sync now" for project tools: push tasks that haven't reached the tool, and pull status changes back. */
export const POST = handler(async () => {
  const ctx = await apiCtx("MEMBER");
  const pushed = await backfillUnsynced(ctx.workspace.id);
  const { changed } = await pollSweep();
  return { ok: true, pushed, pulled: changed };
});
