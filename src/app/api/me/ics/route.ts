import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { feedUrl } from "@/lib/ics";

export const GET = handler(async () => ({ url: await feedUrl((await apiCtx("VIEWER")).user.id) }));
/** Rotate: the old URL stops working immediately. */
export const POST = handler(async () => ({ url: await feedUrl((await apiCtx("VIEWER")).user.id, true) }));
