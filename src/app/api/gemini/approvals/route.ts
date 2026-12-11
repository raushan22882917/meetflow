import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { audit } from "@/lib/audit";
import { decideApproval, listPendingApprovals } from "@/lib/gemini/approvals";

export const GET = handler(async () => {
  const ctx = await apiCtx("ADMIN");
  return { approvals: await listPendingApprovals(ctx.workspace.id) };
});

const body = z.object({ id: z.string().min(1), decision: z.enum(["approve", "reject"]), note: z.string().max(300).optional() });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const b = body.parse(await req.json());
  const r = await decideApproval(ctx.workspace.id, b.id, b.decision, ctx.user.id, b.note);
  await audit(ctx.workspace.id, ctx.user.id, `gemini.approval.${b.decision}`, "gemini", b.id, {});
  return r;
});
