import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { parseSettings, workspaceSettingsSchema } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { BUSINESS_ONLY } from "@/lib/billing";

export const PATCH = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const patch = workspaceSettingsSchema.partial().parse(await req.json());
  if (patch.retentionDays) BUSINESS_ONLY(ctx.workspace.plan);
  const next = parseSettings({ ...(ctx.workspace.settings as object), ...patch });
  await db.workspace.update({ where: { id: ctx.workspace.id }, data: { settings: next } });
  await audit(ctx.workspace.id, ctx.user.id, "settings.updated", "workspace", ctx.workspace.id, { keys: Object.keys(patch) });
  return next;
});

/** Data deletion: purge transcripts (keeps tasks/decisions) or the whole meeting history. */
export const DELETE = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const scope = z.enum(["transcripts", "meetings"]).parse(new URL(req.url).searchParams.get("scope"));
  const where = { workspaceId: ctx.workspace.id };
  const n = scope === "transcripts" ? (await db.transcript.deleteMany({ where: { meeting: where } })).count : (await db.meeting.deleteMany({ where })).count;
  await audit(ctx.workspace.id, ctx.user.id, `data.purged.${scope}`, "workspace", ctx.workspace.id, { count: n });
  return { deleted: n };
});
