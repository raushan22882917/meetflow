import { z } from "zod";
import type { KeyCtx } from "./apikey";
import { HttpError } from "./rbac";
import * as svc from "./service";

type Tool = { name: string; description: string; scope: "read" | "write"; schema: z.ZodObject<z.ZodRawShape>; run: (c: KeyCtx, a: any) => Promise<unknown> };

const id = z.object({ id: z.string().describe("Task id") });

export const TOOLS: Tool[] = [
  { name: "get_workspace_summary", scope: "read", description: "Counts of open, overdue, awaiting-review and completed tasks. Good first call to see how the team is doing.", schema: z.object({}), run: (c) => svc.workspaceSummary(c) },
  { name: "list_tasks", scope: "read", description: "List tasks. Filter by status (TODO, IN_PROGRESS, DONE, PENDING_REVIEW), owner_email, meeting_id, overdue=true, or text query q. Returns next_cursor for paging.", schema: svc.taskListSchema, run: (c, a) => svc.listTasks(c, a) },
  { name: "get_task", scope: "read", description: "Get one task by id, including the quote it came from and linked Jira/Notion/etc. items.", schema: id, run: (c, a) => svc.getTask(c, a.id) },
  { name: "create_task", scope: "write", description: "Create a task. status=TODO makes it active immediately (syncs to the PM tool and notifies the owner); status=PENDING_REVIEW queues it for human review. owner_email must be a workspace member; due_date is YYYY-MM-DD.", schema: svc.taskCreateSchema, run: (c, a) => svc.createTask(c, a) },
  { name: "update_task", scope: "write", description: "Update a task's title, description, owner_email, due_date, priority or status. Changes sync to the linked PM tool.", schema: id.extend(svc.taskUpdateSchema.shape), run: (c, { id: tid, ...rest }) => svc.updateTask(c, tid, rest) },
  { name: "complete_task", scope: "write", description: "Mark a task done. Stops reminders and updates the linked PM tool.", schema: id, run: (c, a) => svc.updateTask(c, a.id, { status: "DONE" }) },
  { name: "list_meetings", scope: "read", description: "List meetings (newest first); optional text query q.", schema: svc.listSchema, run: (c, a) => svc.listMeetings(c, a) },
  { name: "get_meeting", scope: "read", description: "Get a meeting's summary, decisions, open questions, risks and extracted tasks.", schema: z.object({ id: z.string().describe("Meeting id") }), run: (c, a) => svc.getMeeting(c, a.id) },
  { name: "add_meeting_from_transcript", scope: "write", description: "Submit a transcript ('Speaker: text' per line). Action items are extracted in the background; call get_meeting a few seconds later until status is REVIEW or DONE.", schema: svc.meetingCreateSchema, run: (c, a) => svc.createMeeting(c, a) },
  { name: "search_decisions", scope: "read", description: "Search the decision log across all meetings.", schema: svc.listSchema, run: (c, a) => svc.listDecisions(c, a) },
  { name: "list_members", scope: "read", description: "List workspace members (names, emails, roles). Use emails as owner_email.", schema: z.object({}), run: (c) => svc.listMembers(c) },
];

const jsonSchema = (s: z.ZodType) => { const j = z.toJSONSchema(s, { io: "input" }) as Record<string, unknown>; delete j.$schema; return j; };
export const toolList = () => TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: jsonSchema(t.schema) }));

const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const err = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Handle one JSON-RPC message. Returns null for notifications (no response). */
export async function handleRpc(msg: Rpc, c: KeyCtx) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return err(msg?.id, -32600, "Invalid Request");
  const isNote = msg.id === undefined;
  switch (msg.method) {
    case "initialize":
      return ok(msg.id, {
        protocolVersion: SUPPORTED.includes(msg.params?.protocolVersion) ? msg.params.protocolVersion : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "notemaker", version: "1.0.0" },
        instructions: "Notemaker turns meetings into tracked tasks. Use get_workspace_summary for an overview, list_tasks to find work, create_task/update_task/complete_task to change it, and add_meeting_from_transcript to extract tasks from a transcript.",
      });
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: toolList() });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return err(msg.id, -32602, `Unknown tool: ${msg.params?.name}`);
      if (tool.scope === "write" && !c.scopes.includes("write"))
        return ok(msg.id, { isError: true, content: [{ type: "text", text: 'This API key is read-only. Create a key with the "write" scope to use this tool.' }] });
      try {
        const args = tool.schema.parse(msg.params?.arguments ?? {});
        const out = await tool.run(c, args);
        return ok(msg.id, { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: undefined });
      } catch (e) {
        const text = e instanceof z.ZodError ? `Invalid arguments: ${e.issues.map((i) => `${i.path.join(".") || "args"}: ${i.message}`).join("; ")}` : e instanceof HttpError ? e.message : "Internal error";
        if (!(e instanceof z.ZodError) && !(e instanceof HttpError)) console.error("[mcp]", e);
        return ok(msg.id, { isError: true, content: [{ type: "text", text }] });
      }
    }
    default:
      if (isNote || msg.method.startsWith("notifications/")) return null;
      return err(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
