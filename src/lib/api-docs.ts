import { z } from "zod";
import { listSchema, meetingCreateSchema, taskCreateSchema, taskListSchema, taskUpdateSchema } from "./service";

/** Single source of truth for the REST reference page and the OpenAPI document. */
export type Endpoint = { method: "GET" | "POST" | "PATCH" | "DELETE"; path: string; scope: "read" | "write"; summary: string; query?: z.ZodType; body?: z.ZodType; status?: number; example: string };

export const ENDPOINTS: Endpoint[] = [
  { method: "GET", path: "/tasks", scope: "read", summary: "List tasks (filter by status, owner, meeting, overdue, text). Cursor pagination.", query: taskListSchema, example: "?status=TODO&overdue=true&limit=20" },
  { method: "POST", path: "/tasks", scope: "write", summary: "Create a task. Status TODO pushes it to your PM tool and notifies the owner; PENDING_REVIEW sends it to the review queue.", body: taskCreateSchema, status: 201, example: '{"title":"Send Q3 deck","owner_email":"priya@acme.com","due_date":"2026-11-02","priority":"HIGH"}' },
  { method: "GET", path: "/tasks/{id}", scope: "read", summary: "Get one task, including linked PM-tool items.", example: "" },
  { method: "PATCH", path: "/tasks/{id}", scope: "write", summary: "Update fields or status (e.g. `DONE`). Changes sync to the linked PM tool.", body: taskUpdateSchema, example: '{"status":"DONE"}' },
  { method: "DELETE", path: "/tasks/{id}", scope: "write", summary: "Delete a task.", example: "" },
  { method: "GET", path: "/meetings", scope: "read", summary: "List meetings, newest first.", query: listSchema, example: "?q=roadmap" },
  { method: "POST", path: "/meetings", scope: "write", summary: "Submit a transcript. AI extraction runs in the background (202). Poll GET /meetings/{id} until `status` is `REVIEW` or `DONE`.", body: meetingCreateSchema, status: 202, example: '{"title":"Weekly sync","transcript":"Priya: I\'ll send the deck by Friday.\\nRahul: I will fix the webhook bug tomorrow."}' },
  { method: "GET", path: "/meetings/{id}", scope: "read", summary: "Meeting with summary, decisions, open questions, risks and extracted tasks.", example: "" },
  { method: "GET", path: "/decisions", scope: "read", summary: "Searchable decision log.", query: listSchema, example: "?q=pricing" },
  { method: "GET", path: "/members", scope: "read", summary: "Workspace members (use `email` as `owner_email` when creating tasks).", example: "" },
  { method: "GET", path: "/summary", scope: "read", summary: "Counts of open, overdue, awaiting-review and completed tasks.", example: "" },
];

export const WEBHOOK_EVENTS: [string, string][] = [
  ["meeting.processed", "Extraction finished. Payload: meeting id, title, summary, task count."],
  ["task.created", "A task was approved/created and is now active."],
  ["task.updated", "A task's status, owner, due date or priority changed."],
  ["task.completed", "A task was marked done (from the app, Slack, WhatsApp, email, your API, or a synced PM tool)."],
];

export const MCP_TOOLS_DOC = (tools: { name: string; description: string }[]) => tools;

export function openApi(baseUrl: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of ENDPOINTS) {
    const op: Record<string, unknown> = {
      summary: e.summary, security: [{ bearer: [] }], "x-scope": e.scope,
      responses: { [e.status ?? 200]: { description: "OK" }, 401: { description: "Invalid key" }, 429: { description: "Rate limited" } },
    };
    const params: unknown[] = [];
    if (e.path.includes("{id}")) params.push({ name: "id", in: "path", required: true, schema: { type: "string" } });
    if (e.query) {
      const js = z.toJSONSchema(e.query, { io: "input" }) as { properties?: Record<string, unknown> };
      for (const [name, schema] of Object.entries(js.properties ?? {})) params.push({ name, in: "query", schema });
    }
    if (params.length) op.parameters = params;
    if (e.body) op.requestBody = { required: true, content: { "application/json": { schema: z.toJSONSchema(e.body, { io: "input" }) } } };
    (paths[e.path] ??= {})[e.method.toLowerCase()] = op;
  }
  return {
    openapi: "3.1.0",
    info: { title: "Promisely API", version: "1.0.0", description: "Turn meetings into tracked, followed-up tasks from your own software." },
    servers: [{ url: `${baseUrl}/api/v1` }],
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "API key from Developers → API keys (af_…)" } } },
    paths,
  };
}
