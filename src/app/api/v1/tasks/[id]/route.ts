export const dynamic = "force-dynamic";
import { v1 } from "@/lib/v1";
import { deleteTask, getTask, taskUpdateSchema, updateTask } from "@/lib/service";

type P = { id: string };
export const GET = v1<P>("read", async (_r, c, p) => getTask(c, p.id));
export const PATCH = v1<P>("write", async (req, c, p) => updateTask(c, p.id, taskUpdateSchema.parse(await req.json())));
export const DELETE = v1<P>("write", async (_r, c, p) => deleteTask(c, p.id));
