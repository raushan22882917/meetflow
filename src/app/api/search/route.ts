import { PLANS } from "@/lib/plans";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { searchTranscripts } from "@/lib/search";

export const GET = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 200);
  return { hits: await searchTranscripts(ctx.workspace.id, q, 40, PLANS[ctx.workspace.plan].historyDays) };
});
