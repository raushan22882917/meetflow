import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { HOOK_PROVIDERS, postRich } from "@/lib/comms/hooks";

const body = z.object({ provider: z.enum(["discord", "gchat", "telegram"]) });

/** "Send test message" so admins can verify a chat connection before relying on it. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("ADMIN");
  const { provider } = body.parse(await req.json());
  if (!HOOK_PROVIDERS.includes(provider)) throw new HttpError(400, "Unsupported");
  try {
    const ok = await postRich(ctx.workspace.id, provider, { title: "✅ Notemaker is connected", text: "You'll get meeting summaries and task reminders here.", links: [{ label: "Open Notemaker", url: process.env.APP_URL ?? "https://example.com" }] });
    if (!ok) throw new HttpError(400, "Finish the setup fields and Save first");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, `Delivery failed: ${(e as Error).message}`);
  }
  return { ok: true };
});
