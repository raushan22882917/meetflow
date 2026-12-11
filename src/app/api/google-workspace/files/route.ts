import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { listGoogleDriveFiles, syncGoogleDocToKnowledge } from "@/lib/google-workspace";

export const GET = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const q = new URL(req.url).searchParams.get("q") ?? undefined;
  const files = await listGoogleDriveFiles(ctx.workspace.id, q);
  return { files };
});

const syncBody = z.object({ fileId: z.string().min(1) });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const { fileId } = syncBody.parse(await req.json());
  const doc = await syncGoogleDocToKnowledge(ctx.workspace.id, ctx.user.id, fileId);
  return { doc };
});
