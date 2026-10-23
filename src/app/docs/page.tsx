export const dynamic = "force-dynamic";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { ENDPOINTS, WEBHOOK_EVENTS } from "@/lib/api-docs";
import { CONNECTIONS } from "@/lib/docs-content";
import { isEnabled } from "@/lib/integrations/enabled";
import { toolList } from "@/lib/mcp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "Docs: REST API, webhooks, MCP server and integration setup", description: "Developer documentation for Notemaker: REST API with OpenAPI spec, signed webhooks, an MCP server for Claude and Cursor, and step-by-step setup for every integration.", path: "/docs" });

const base = () => process.env.APP_URL ?? "http://localhost:3000";
const Code = ({ children }: { children: string }) => <pre className="my-3 overflow-x-auto rounded-xl border border-border bg-card/70 p-4 font-mono text-xs leading-relaxed text-foreground/90">{children}</pre>;
const H2 = ({ id, children }: { id: string; children: React.ReactNode }) => <h2 id={id} className="font-display mb-3 mt-14 scroll-mt-24 border-b border-border pb-3 text-3xl">{children}</h2>;
const H3 = ({ children }: { children: React.ReactNode }) => <h3 className="mb-1 mt-7 text-base font-semibold">{children}</h3>;
const P = ({ children }: { children: React.ReactNode }) => <p className="my-2 text-sm leading-relaxed text-muted-foreground">{children}</p>;
const code = "rounded bg-muted px-1 py-0.5 text-xs";

const NAV = [["start", "Quickstart"], ["connect", "Where to connect"], ["api", "REST API"], ["webhooks", "Webhooks"], ["mcp", "MCP server"], ["limits", "Roles, limits, security"]];

export default function Docs() {
  const B = base();
  return (
    <div>
      <SiteHeader />
      <div className="mx-auto flex max-w-6xl gap-10 px-4 py-10">
        <aside className="sticky top-20 hidden h-fit w-48 shrink-0 text-sm lg:block">
          <div className="eyebrow mb-2">Documentation</div>
          {NAV.map(([id, l]) => <a key={id} href={`#${id}`} className="block rounded px-2 py-1 hover:bg-muted">{l}</a>)}
          <div className="eyebrow mb-2 mt-5">Reference</div>
          <a href="/api/v1/openapi.json" className="block rounded px-2 py-1 hover:bg-muted">OpenAPI JSON</a>
          <Link href="/developers" className="block rounded px-2 py-1 hover:bg-muted">Get API keys →</Link>
        </aside>

        <main className="min-w-0 flex-1">
          <p className="eyebrow">Documentation</p>
          <h1 className="font-display mt-2 text-5xl">Build on Notemaker</h1>
          <P>Notemaker turns meetings into tracked tasks: it extracts decisions and action items from a transcript, lets you review them, pushes them to your project tool, and follows up until they are done. Everything the app does is also available to your own software through a REST API, signed webhooks, and an MCP server for AI assistants.</P>
          <Code>{`meeting / transcript ──► AI extraction ──► review ──► Jira · Asana · Trello · Notion …
                                                │              │
                       REST API ◄───────────────┤              ├──► Slack · Teams · WhatsApp · email reminders
                       Webhooks ◄───────────────┤              │
                       MCP (Claude, Cursor) ◄───┘   status changes sync back both ways`}</Code>

          <H2 id="start">Quickstart (5 minutes)</H2>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li><b className="text-foreground">Sign up</b> at <Link className="text-primary" href="/signup">/signup</Link> (email, or Google/Microsoft) and create your workspace.</li>
            <li><b className="text-foreground">Add a meeting</b>: Meetings → Add meeting. Paste a transcript (<code className={code}>Priya: I&apos;ll send the deck by Friday</code>), upload a .txt/.vtt/audio file, or send the bot to a live Zoom/Meet/Teams link.</li>
            <li><b className="text-foreground">Review</b>: Review tasks shows each extracted task with owner, deadline, confidence and the exact quote. Approve, edit or delete in one click.</li>
            <li><b className="text-foreground">Connect your tools</b> (see below). Approved tasks are pushed to your default project tool and owners get reminders.</li>
            <li><b className="text-foreground">Integrate your own software</b>: Developers → create an API key.</li>
          </ol>

          <H2 id="connect">Where to connect what</H2>
          <P>All connections live under <Link className="text-primary" href="/integrations">Integrations</Link> (admins only). Your callback/redirect URLs are your app URL plus the path shown. For this deployment the app URL is <code className={code}>{B}</code>. Self-hosting? Put the credentials in <code className={code}>.env</code> (see the README).</P>
          <div className="space-y-3">
            {CONNECTIONS.filter((c) => isEnabled(c.id) || ["ics", "zapier", "bot"].includes(c.id)).map((c) => (
              <details key={c.id} className="rounded-xl border border-border bg-card/50 p-4" id={c.id}>
                <summary className="cursor-pointer text-sm font-medium">{c.name} <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">{c.kind}</span></summary>
                <div className="mt-3 text-sm text-muted-foreground">
                  <p><b className="text-foreground">Where:</b> {c.where}</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">{c.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                  {c.callback && <p className="mt-2"><b className="text-foreground">Callback / webhook URL:</b> <code className={code}>{B}{c.callback}</code></p>}
                  {c.env.length > 0 && <p className="mt-1"><b className="text-foreground">Self-host env:</b> <code className={code}>{c.env.join(", ")}</code></p>}
                </div>
              </details>
            ))}
          </div>

          <H2 id="api">REST API</H2>
          <P>Base URL <code className={code}>{B}/api/v1</code>. JSON in, JSON out. Machine-readable spec: <a className="text-primary" href="/api/v1/openapi.json">/api/v1/openapi.json</a> (import into Postman, Insomnia, or an SDK generator).</P>
          <H3>Authentication</H3>
          <P>Create a key under Developers → API keys. Send it as a Bearer token. Keys are workspace-scoped; <b>read</b> keys can only GET, <b>read + write</b> keys can also create, update and delete. Keys are shown once and stored hashed. Revoke a key any time.</P>
          <Code>{`curl ${B}/api/v1/summary \\
  -H "Authorization: Bearer af_YOUR_KEY"`}</Code>
          <H3>Conventions</H3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li><b className="text-foreground">Errors</b> use one shape: <code className={code}>{`{"error":{"code":"not_found","message":"Task not found"}}`}</code>. Codes: invalid_request (400), unauthorized (401), plan_limit (402), forbidden (403), not_found (404), unprocessable (422), rate_limited (429), internal (500). Every response has an <code className={code}>x-request-id</code> header; quote it in support requests.</li>
            <li><b className="text-foreground">Pagination</b>: list endpoints take <code className={code}>limit</code> (1-100, default 25) and <code className={code}>cursor</code>; responses contain <code className={code}>data</code>, <code className={code}>has_more</code>, <code className={code}>next_cursor</code>.</li>
            <li><b className="text-foreground">Rate limit</b>: 120 requests/minute per key (429 when exceeded). Dates are <code className={code}>YYYY-MM-DD</code>; timestamps are ISO 8601 UTC.</li>
            <li><b className="text-foreground">Plan limits</b>: the Free plan's 5 meetings/month applies to <code className={code}>POST /meetings</code> too (402).</li>
          </ul>
          <H3>Endpoints</H3>
          <div className="space-y-2">
            {ENDPOINTS.map((e) => (
              <details key={e.method + e.path} className="rounded-xl border border-border bg-card/50 p-3">
                <summary className="cursor-pointer text-sm"><span className={`mr-2 inline-block w-14 rounded px-1.5 py-0.5 text-center font-mono text-[10px] font-bold ${e.method === "GET" ? "bg-emerald-400/10 text-emerald-300" : e.method === "DELETE" ? "bg-red-400/10 text-red-300" : "bg-sky-400/10 text-sky-300"}`}>{e.method}</span><code className="text-xs">/api/v1{e.path}</code> <span className="ml-2 text-xs text-muted-foreground">{e.summary.split(".")[0]}</span></summary>
                <div className="mt-2 text-sm text-muted-foreground"><p>{e.summary}</p><p className="mt-1 text-xs">Scope: <b>{e.scope}</b>{e.status ? ` · Returns ${e.status}` : ""}</p>
                  <Code>{e.method === "GET" || e.method === "DELETE" ? `curl -X ${e.method} "${B}/api/v1${e.path.replace("{id}", "task_id")}${e.example}" \\\n  -H "Authorization: Bearer af_YOUR_KEY"` : `curl -X ${e.method} ${B}/api/v1${e.path.replace("{id}", "task_id")} \\\n  -H "Authorization: Bearer af_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${e.example}'`}</Code></div>
              </details>
            ))}
          </div>
          <H3>Example: push a transcript, then read the tasks (Node 18+)</H3>
          <Code>{`const H = { Authorization: "Bearer " + process.env.ACTIONFLOW_KEY, "Content-Type": "application/json" };
const api = (p, o) => fetch("${B}/api/v1" + p, { headers: H, ...o }).then(r => r.json());

const { id } = await api("/meetings", { method: "POST", body: JSON.stringify({
  title: "Sprint planning",
  transcript: "Priya: I'll finalize pricing by Wednesday.\\nRahul: I will fix the webhook retries tomorrow.",
})});

let m;
do { await new Promise(r => setTimeout(r, 2000)); m = await api("/meetings/" + id); }
while (m.status === "PROCESSING");
console.log(m.summary, m.tasks);`}</Code>
          <H3>Example: complete a task from your own software (Python)</H3>
          <Code>{`import os, requests
r = requests.patch(f"${B}/api/v1/tasks/{task_id}",
    headers={"Authorization": f"Bearer {os.environ['ACTIONFLOW_KEY']}"},
    json={"status": "DONE"})
r.raise_for_status()   # reminders stop and the linked Jira/Notion item is updated`}</Code>

          <H2 id="webhooks">Webhooks</H2>
          <P>Developers → Webhooks → add an HTTPS endpoint and choose events. We POST JSON and expect a 2xx within 8 seconds; failures retry 3 times, and an endpoint is auto-disabled after 20 consecutive failed events (re-enable it in the UI). Use <b>Send test</b> to check your endpoint.</P>
          <div className="my-3 overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><tbody className="divide-y divide-border">{WEBHOOK_EVENTS.map(([e, d]) => <tr key={e}><td className="p-2 font-mono text-xs">{e}</td><td className="p-2 text-muted-foreground">{d}</td></tr>)}</tbody></table></div>
          <Code>{`POST /your/endpoint
X-Webhook-Signature: t=1760000000,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
Content-Type: application/json

{
  "id": "evt_9fKq…", "type": "task.completed", "created": "2026-10-16T10:30:00.000Z",
  "data": { "task": { "id": "…", "title": "Send deck", "status": "DONE", "owner": {…}, "due_date": "2026-10-16", … } }
}`}</Code>
          <H3>Verify the signature</H3>
          <P>The signature is <code className={code}>HMAC-SHA256(secret, timestamp + "." + rawBody)</code> in hex. Reject requests whose timestamp is more than 5 minutes old. Always verify against the <b>raw</b> body.</P>
          <Code>{`// Node / Express
import { createHmac, timingSafeEqual } from "crypto";
app.post("/hooks/notemaker", express.raw({ type: "application/json" }), (req, res) => {
  const [t, v1] = req.get("X-Webhook-Signature").split(",").map(p => p.split("=")[1]);
  const expected = createHmac("sha256", process.env.AF_WEBHOOK_SECRET).update(t + "." + req.body).digest("hex");
  const ok = expected.length === v1.length && timingSafeEqual(Buffer.from(expected), Buffer.from(v1))
             && Math.abs(Date.now() / 1000 - Number(t)) < 300;
  if (!ok) return res.sendStatus(400);
  const event = JSON.parse(req.body);   // handle event.type
  res.sendStatus(200);
});`}</Code>
          <Code>{`# Python / Flask
import hmac, hashlib, time
def verify(secret, header, raw_body: bytes) -> bool:
    parts = dict(p.split("=", 1) for p in header.split(","))
    expected = hmac.new(secret.encode(), f"{parts['t']}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts["v1"]) and abs(time.time() - int(parts["t"])) < 300`}</Code>

          <H2 id="mcp">MCP server (for AI assistants)</H2>
          <P>Notemaker ships a remote <b>Model Context Protocol</b> server so assistants like Claude and Cursor can answer &quot;what&apos;s overdue?&quot;, &quot;what did we decide about pricing?&quot; and create or complete tasks. Endpoint: <code className={code}>{B}/api/mcp</code> (Streamable HTTP, stateless). Authenticate with the same API key; its scopes limit which tools work, so give assistants a <b>read-only</b> key unless you want them to change things.</P>
          <H3>Connect</H3>
          <Code>{`# Claude Code
claude mcp add --transport http notemaker ${B}/api/mcp \\
  --header "Authorization: Bearer af_YOUR_KEY"`}</Code>
          <Code>{`// Claude Desktop → Settings → Developer → Edit Config
{ "mcpServers": { "notemaker": {
    "command": "npx",
    "args": ["-y", "mcp-remote", "${B}/api/mcp", "--header", "Authorization: Bearer af_YOUR_KEY"] } } }`}</Code>
          <Code>{`// Cursor → ~/.cursor/mcp.json
{ "mcpServers": { "notemaker": { "url": "${B}/api/mcp", "headers": { "Authorization": "Bearer af_YOUR_KEY" } } } }`}</Code>
          <P>Anything else that speaks MCP over HTTP works the same way. You can also test by hand:</P>
          <Code>{`curl ${B}/api/mcp -H "Authorization: Bearer af_YOUR_KEY" -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`}</Code>
          <H3>Tools</H3>
          <div className="my-3 overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><tbody className="divide-y divide-border">{toolList().map((t) => <tr key={t.name}><td className="whitespace-nowrap p-2 align-top font-mono text-xs">{t.name}</td><td className="p-2 text-xs text-muted-foreground">{t.description}</td></tr>)}</tbody></table></div>
          <H3>Things to ask</H3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground"><li>&quot;What&apos;s overdue, and who owns it?&quot;</li><li>&quot;Summarize the last three meetings and list open questions.&quot;</li><li>&quot;Create a high-priority task for priya@acme.com to send the Q3 deck by Friday.&quot;</li><li>&quot;Here&apos;s a transcript… extract the action items.&quot;</li></ul>

          <H2 id="limits">Roles, limits and security</H2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li><b className="text-foreground">Roles</b>: Admin (everything, incl. integrations, keys, billing), Member (edit tasks, add meetings), Viewer (read only).</li>
            <li><b className="text-foreground">Plans</b>: Free = 1 user, 1 recording hour and 5 AI questions a month; Pro (₹999) = 1 user, 8 hours, 100 questions; Team Pro (₹2,999) = 5 users, 25 shared hours, 500 shared questions, automations and team analytics. See <Link className="text-primary" href="/pricing">pricing</Link>.</li>
            <li><b className="text-foreground">Data</b>: transcripts and integration tokens are AES-256-GCM encrypted at rest. API keys and webhook secrets are workspace-scoped; keys are stored hashed. Delete transcripts or meetings in Settings; set retention on Business.</li>
            <li><b className="text-foreground">Recording consent</b>: the bot announces itself by name and posts your configurable consent message in the meeting chat.</li>
            <li><b className="text-foreground">AI usage</b>: one compact extraction call per meeting. Settings → AI &amp; services shows the model and monthly token use.</li>
          </ul>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
