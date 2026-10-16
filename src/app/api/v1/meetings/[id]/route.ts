export const dynamic = "force-dynamic";
import { v1 } from "@/lib/v1";
import { getMeeting } from "@/lib/service";

export const GET = v1<{ id: string }>("read", async (_r, c, p) => getMeeting(c, p.id));
