export const dynamic = "force-dynamic";
import { v1, query } from "@/lib/v1";
import { listDecisions, listSchema } from "@/lib/service";

export const GET = v1("read", async (req, c) => listDecisions(c, listSchema.parse(query(req))));
