export const dynamic = "force-dynamic";
import { v1 } from "@/lib/v1";
import { listMembers } from "@/lib/service";

export const GET = v1("read", async (_r, c) => listMembers(c));
