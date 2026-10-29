import { z } from "zod";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { redeemLinkCode } from "@/lib/discord";

/** The Discord bot redeems the code a member typed with /notemaker link. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = z.object({ code: z.string().min(4).max(12), guildId: z.string().max(40), guildName: z.string().max(100) }).parse(await req.json());
  return redeemLinkCode(b.code, b.guildId, b.guildName);
});
