export const dynamic = "force-dynamic";
import { v1, query } from "@/lib/v1";
import { createTask, listTasks, taskCreateSchema, taskListSchema } from "@/lib/service";

export const GET = v1("read", async (req, c) => listTasks(c, taskListSchema.parse(query(req))));
export const POST = v1("write", async (req, c) => createTask(c, taskCreateSchema.parse(await req.json())), 201);
