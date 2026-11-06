export const dynamic = "force-dynamic";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Bot, Braces, ChevronDown, ExternalLink, Info, KeyRound, Plug, Rocket, ShieldCheck, Webhook } from "lucide-react";
import { CodeBlock, DocsChips, DocsNav } from "./docs-ui";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { ENDPOINTS, WEBHOOK_EVENTS } from "@/lib/api-docs";
import { CONNECTIONS } from "@/lib/docs-content";
import { isEnabled } from "@/lib/integrations/enabled";
import { toolList } from "@/lib/mcp";
import { pageMeta } from "@/lib/seo";
import { publicSiteUrl } from "@/lib/brand";

export const metadata = pageMeta({ title: "Docs: REST API, webhooks, MCP server and integration setup", description: "Developer documentation for Notemaker: REST API with OpenAPI spec, signed webhooks, an MCP server for Claude and Cursor, and step-by-step setup for every integration.", path: "/docs" });

const base = publicSiteUrl;
const Code = CodeBlock;
const H2 = ({ id, icon: Icon, eyebrow, children }: { id: string; icon: LucideIcon; eyebrow?: string; children: React.ReactNode }) => (
  <div id={id} className="group mt-20 scroll-mt-32 first:mt-0 lg:scroll-mt-24">
    {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
    <h2 className="flex items-center gap-3 font-display text-3xl sm:text-[2rem]">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-card"><Icon className="h-[18px] w-[18px]" aria-hidden /></span>
      {children}
      <a href={`#${id}`} className="text-base font-normal text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100" aria-label="Link to this section">#</a>
    </h2>
  </div>
);
const H3 = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 mt-10 text-lg font-semibold tracking-tight">{children}</h3>;
const P = ({ children }: { children: React.ReactNode }) => <p className="my-3 text-[15px] leading-7 text-muted-foreground">{children}</p>;
const Note = ({ children }: { children: React.ReactNode }) => <div className="my-5 flex gap-3 rounded-xl border border-sky-400/20 bg-sky-400/[0.06] p-4 text-sm leading-6 text-sky-100/80"><Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden /><div>{children}</div></div>;
const code = "rounded-md border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[0.8em] text-foreground/90";
const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";
const METHOD: Record<string, string> = { GET: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300", POST: "border-sky-400/25 bg-sky-400/10 text-sky-300", PATCH: "border-amber-400/25 bg-amber-400/10 text-amber-300", PUT: "border-amber-400/25 bg-amber-400/10 text-amber-300", DELETE: "border-red-400/25 bg-red-400/10 text-red-300" };

const NAV: [string, string][] = [["start", "Quickstart"], ["connect", "Where to connect"], ["api", "REST API"], ["webhooks", "Webhooks"], ["mcp", "MCP server"], ["limits", "Roles, limits, security"]];
const CARDS: [string, LucideIcon, string, string][] = [
  ["start", Rocket, "Quickstart", "From sign-up to synced tasks in five minutes."],
  ["api", Braces, "REST API", "Create and read meetings and tasks from your code."],
  ["webhooks", Webhook, "Webhooks", "Signed events when tasks change."],
  ["mcp", Bot, "MCP server", "Let Claude or Cursor query your meetings."],
];
const FLOW: [string, string][] = [["Meeting", "bot, transcript or audio"], ["AI extraction", "tasks, owners, deadlines"], ["Review", "approve in one click"], ["Your tools", "Jira, Asana, Notion, reminders"]];

export default function Docs() {
  const B = base();
  return (
    <div>
      <SiteHeader />
      <div className="mx-auto flex max-w-6xl gap-12 px-4 pb-24 pt-8 sm:px-6 lg:pt-12">
        <aside className="sticky top-24 hidden h-[calc(100vh-7rem)] w-56 shrink-0 flex-col overflow-y-auto lg:flex">
          <p className="eyebrow mb-3 px-3">Documentation</p>
          <DocsNav items={NAV} />
          <p className="eyebrow mb-3 mt-8 px-3">Reference</p>
          <a href="/api/v1/openapi.json" className="flex items-center justify-between rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-white/[0.04] hover:text-foreground">OpenAPI JSON <ExternalLink className="h-3.5 w-3.5" /></a>
          <Link href="/developers" className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-card/60 p-3 text-sm transition-colors hover:border-white/20">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-foreground text-background"><KeyRound className="h-4 w-4" /></span>
            <span><span className="block font-medium">Get API keys</span><span className="text-xs text-muted-foreground">Developers settings</span></span>
          </Link>
        </aside>

        <main className="min-w-0 flex-1 lg:max-w-3xl">
          <DocsChips items={NAV} />
          <header className="pb-4 pt-4">
            <p className="eyebrow section-eyebrow">Documentation</p>
            <h1 className="font-display mt-3 text-4xl sm:text-5xl">Build on Notemaker</h1>
            <p className="mt-5 text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">Notemaker turns meetings into tracked tasks: it extracts decisions and action items from a transcript, lets you review them, pushes them to your project tool, and follows up until they are done. Everything the app does is also available to your own software through a REST API, signed webhooks, and an MCP server for AI assistants.</p>
          </header>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {CARDS.map(([id, Icon, t, d]) => (
              <a key={id} href={`#${id}`} className="card-lift group flex gap-3.5 rounded-2xl border border-border bg-card/50 p-4 hover:bg-card">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-background"><Icon className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0"><span className="flex items-center gap-1.5 font-medium">{t}<ArrowRight className="h-3.5 w-3.5 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" /></span><span className="mt-0.5 block text-sm text-muted-foreground">{d}</span></span>
              </a>
            ))}
          </div>

          <figure className="mt-8 rounded-2xl border border-border bg-card/40 p-5" aria-label="How data flows through Notemaker">
            <ol className="grid gap-2 sm:grid-cols-4 sm:gap-0">
              {FLOW.map(([t, d], i) => (
                <li key={t} className="relative flex items-center gap-3 sm:flex-col sm:text-center">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-background font-mono text-xs">{i + 1}</span>
                  <span><span className="block text-sm font-medium">{t}</span><span className="block text-xs text-muted-foreground">{d}</span></span>
                  {i < FLOW.length - 1 && <span className="absolute left-[calc(50%+1.5rem)] top-4 hidden h-px w-[calc(100%-3rem)] bg-gradient-to-r from-white/25 to-white/5 sm:block" aria-hidden />}
                </li>
              ))}
            </ol>
            <figcaption className="mt-4 border-t border-border pt-4 text-center text-xs text-muted-foreground">REST API, webhooks and MCP read and write at every step · status changes sync back both ways</figcaption>
          </figure>

          <H2 id="start" icon={Rocket} eyebrow="Get started">Quickstart <span className="text-muted-foreground">(5 minutes)</span></H2>
          <ol className="relative mt-6 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-border">
            <li className="relative pb-6 pl-12 last:pb-0">
              <span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border border-border bg-card font-mono text-xs">1</span>
              <p className="pt-1 font-medium text-foreground">Sign up</p>
              <p className="mt-1 text-[15px] leading-7 text-muted-foreground">Go to <Link className={link} href="/signup">/signup</Link> (email, or Google/Microsoft) and create your workspace.</p>
            </li>
            <li className="relative pb-6 pl-12 last:pb-0">
              <span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border border-border bg-card font-mono text-xs">2</span>
              <p className="pt-1 font-medium text-foreground">Add a meeting</p>
              <p className="mt-1 text-[15px] leading-7 text-muted-foreground">Meetings → Add meeting. Paste a transcript (<code className={code}>Priya: I&apos;ll send the deck by Friday</code>), upload a .txt/.vtt/audio file, or send the bot to a live Zoom/Meet/Teams link.</p>
            </li>
            <li className="relative pb-6 pl-12 last:pb-0">
              <span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border border-border bg-card font-mono text-xs">3</span>
              <p className="pt-1 font-medium text-foreground">Review</p>
              <p className="mt-1 text-[15px] leading-7 text-muted-foreground">Review tasks shows each extracted task with owner, deadline, confidence and the exact quote. Approve, edit or delete in one click.</p>
            </li>
            <li className="relative pb-6 pl-12 last:pb-0">
              <span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border border-border bg-card font-mono text-xs">4</span>
              <p className="pt-1 font-medium text-foreground">Connect your tools</p>
              <p className="mt-1 text-[15px] leading-7 text-muted-foreground">Set them up in <a className={link} href="#connect">Where to connect what</a>. Approved tasks are pushed to your default project tool and owners get reminders.</p>
            </li>
            <li className="relative pb-6 pl-12 last:pb-0">
              <span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border border-border bg-card font-mono text-xs">5</span>
              <p className="pt-1 font-medium text-foreground">Integrate your own software</p>
              <p className="mt-1 text-[15px] leading-7 text-muted-foreground">Developers → create an API key.</p>
            </li>
          </ol>

          <H2 id="connect" icon={Plug} eyebrow="Integrations">Where to connect what</H2>
          <P>All connections live under <Link className={link} href="/integrations">Integrations</Link> (admins only). Your callback/redirect URLs are your app URL plus the path shown. The app URL is <code className={code}>{B}</code>. Self-hosting? Put the credentials in <code className={code}>.env</code> (see the README).</P>
          <div className="mt-6 space-y-2">
            {CONNECTIONS.filter((c) => isEnabled(c.id) || ["ics", "zapier", "bot"].includes(c.id)).map((c) => (
              <details key={c.id} className="group rounded-xl border border-border bg-card/40 transition-colors open:bg-card/70 hover:border-white/15" id={c.id}>
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-sm font-medium [&::-webkit-details-marker]:hidden">{c.name}<span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-normal text-muted-foreground">{c.kind}</span><ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></summary>
                <div className="border-t border-border px-4 py-4 text-sm leading-6 text-muted-foreground">
                  <p><b className="text-foreground">Where:</b> {c.where}</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">{c.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                  {c.callback && <p className="mt-2"><b className="text-foreground">Callback / webhook URL:</b> <code className={code}>{B}{c.callback}</code></p>}
                  {c.env.length > 0 && <p className="mt-1"><b className="text-foreground">Self-host env:</b> <code className={code}>{c.env.join(", ")}</code></p>}
                </div>
              </details>
            ))}
          </div>

          <H2 id="api" icon={Braces} eyebrow="Reference">REST API</H2>
          <P>Base URL <code className={code}>{B}/api/v1</code>. JSON in, JSON out. Machine-readable spec: <a className={link} href="/api/v1/openapi.json">/api/v1/openapi.json</a> (import into Postman, Insomnia, or an SDK generator).</P>
          <H3>Authentication</H3>
          <P>Create a key under Developers → API keys. Send it as a Bearer token. Keys are workspace-scoped; <b>read</b> keys can only GET, <b>read + write</b> keys can also create, update and delete. Keys are shown once and stored hashed. Revoke a key any time.</P>
          <Code lang="bash" title="Terminal">{`curl ${B}/api/v1/summary \\
  -H "Authorization: Bearer af_YOUR_KEY"`}</Code>
          <H3>Conventions</H3>
          <ul className="my-4 list-disc space-y-2.5 pl-5 text-[15px] leading-7 text-muted-foreground marker:text-white/30">
            <li><b className="text-foreground">Errors</b> use one shape: <code className={code}>{`{"error":{"code":"not_found","message":"Task not found"}}`}</code>. Codes: invalid_request (400), unauthorized (401), plan_limit (402), forbidden (403), not_found (404), unprocessable (422), rate_limited (429), internal (500). Every response has an <code className={code}>x-request-id</code> header; quote it in support requests.</li>
            <li><b className="text-foreground">Pagination</b>: list endpoints take <code className={code}>limit</code> (1-100, default 25) and <code className={code}>cursor</code>; responses contain <code className={code}>data</code>, <code className={code}>has_more</code>, <code className={code}>next_cursor</code>.</li>
            <li><b className="text-foreground">Rate limit</b>: 120 requests/minute per key (429 when exceeded). Dates are <code className={code}>YYYY-MM-DD</code>; timestamps are ISO 8601 UTC.</li>
            <li><b className="text-foreground">Plan limits</b>: the Free plan's 5 meetings/month applies to <code className={code}>POST /meetings</code> too (402).</li>
          </ul>
          <H3>Endpoints</H3>
          <div className="mt-4 overflow-hidden rounded-xl border border-border">
            {ENDPOINTS.map((e) => (
              <details key={e.method + e.path} className="group border-b border-border bg-card/30 last:border-0 open:bg-card/70">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
                  <span className={`w-16 shrink-0 rounded-md border py-0.5 text-center font-mono text-[10px] font-bold ${METHOD[e.method] ?? METHOD.GET}`}>{e.method}</span>
                  <code className="shrink-0 font-mono text-[13px]">{e.path}</code>
                  <span className="hidden min-w-0 truncate text-xs text-muted-foreground sm:block">{e.summary.split(".")[0]}</span>
                  <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="border-t border-border px-4 pb-1 pt-4 text-sm text-muted-foreground"><p className="leading-6">{e.summary}</p>
                  <p className="mt-2 flex flex-wrap gap-2 text-xs"><span className="rounded-md border border-border px-2 py-0.5">Scope: <b className="text-foreground">{e.scope}</b></span>{e.status ? <span className="rounded-md border border-border px-2 py-0.5">Returns <b className="text-foreground">{e.status}</b></span> : null}</p>
                  <Code>{e.method === "GET" || e.method === "DELETE" ? `curl -X ${e.method} "${B}/api/v1${e.path.replace("{id}", e.path.startsWith("/meetings") ? "meeting_id" : e.path.startsWith("/decisions") ? "decision_id" : "task_id")}${e.example}" \\\n  -H "Authorization: Bearer af_YOUR_KEY"` : `curl -X ${e.method} ${B}/api/v1${e.path.replace("{id}", e.path.startsWith("/meetings") ? "meeting_id" : e.path.startsWith("/decisions") ? "decision_id" : "task_id")} \\\n  -H "Authorization: Bearer af_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${e.example}'`}</Code></div>
              </details>
            ))}
          </div>
          <H3>Example: push a transcript, then read the tasks (Node 18+)</H3>
          <Code lang="js" title="Node.js">{`const H = { Authorization: "Bearer " + process.env.ACTIONFLOW_KEY, "Content-Type": "application/json" };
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
          <Code lang="python" title="Python">{`import os, requests
r = requests.patch(f"${B}/api/v1/tasks/{task_id}",
    headers={"Authorization": f"Bearer {os.environ['ACTIONFLOW_KEY']}"},
    json={"status": "DONE"})
r.raise_for_status()   # reminders stop and the linked Jira/Notion item is updated`}</Code>

          <H2 id="webhooks" icon={Webhook} eyebrow="Events">Webhooks</H2>
          <P>Developers → Webhooks → add an HTTPS endpoint and choose events. We POST JSON and expect a 2xx within 8 seconds; failures retry 3 times, and an endpoint is auto-disabled after 20 consecutive failed events (re-enable it in the UI). Use <b>Send test</b> to check your endpoint.</P>
          <div className="my-5 overflow-x-auto rounded-xl border border-border"><table className="w-full text-sm"><thead><tr className="border-b border-border bg-white/[0.03] text-left text-xs text-muted-foreground"><th scope="col" className="px-4 py-2.5 font-medium">Event</th><th scope="col" className="px-4 py-2.5 font-medium">When it fires</th></tr></thead><tbody className="divide-y divide-border">{WEBHOOK_EVENTS.map(([e, d]) => <tr key={e}><td className="whitespace-nowrap px-4 py-2.5 align-top"><code className={code}>{e}</code></td><td className="px-4 py-2.5 text-muted-foreground">{d}</td></tr>)}</tbody></table></div>
          <Code lang="http" title="Example delivery">{`POST /your/endpoint
X-Webhook-Signature: t=1760000000,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
Content-Type: application/json

{
  "id": "evt_9fKq…", "type": "task.completed", "created": "2026-10-16T10:30:00.000Z",
  "data": { "task": { "id": "…", "title": "Send deck", "status": "DONE", "owner": {…}, "due_date": "2026-10-16", … } }
}`}</Code>
          <H3>Verify the signature</H3>
          <Note>The signature is <code className={code}>HMAC-SHA256(secret, timestamp + "." + rawBody)</code> in hex. Reject requests whose timestamp is more than 5 minutes old. Always verify against the <b>raw</b> body.</Note>
          <Code lang="js" title="Node / Express">{`// Node / Express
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
          <Code lang="python" title="Python / Flask">{`# Python / Flask
import hmac, hashlib, time
def verify(secret, header, raw_body: bytes) -> bool:
    parts = dict(p.split("=", 1) for p in header.split(","))
    expected = hmac.new(secret.encode(), f"{parts['t']}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts["v1"]) and abs(time.time() - int(parts["t"])) < 300`}</Code>

          <H2 id="mcp" icon={Bot} eyebrow="AI assistants">MCP server</H2>
          <P>Notemaker ships a remote <b>Model Context Protocol</b> server so assistants like Claude and Cursor can answer &quot;what&apos;s overdue?&quot;, &quot;what did we decide about pricing?&quot; and create or complete tasks. Endpoint: <code className={code}>{B}/api/mcp</code> (Streamable HTTP, stateless). Authenticate with the same API key; its scopes limit which tools work, so give assistants a <b>read-only</b> key unless you want them to change things.</P>
          <H3>Connect</H3>
          <Code lang="bash" title="Claude Code">{`# Claude Code
claude mcp add --transport http notemaker ${B}/api/mcp \\
  --header "Authorization: Bearer af_YOUR_KEY"`}</Code>
          <Code lang="json" title="Claude Desktop">{`// Claude Desktop → Settings → Developer → Edit Config
{ "mcpServers": { "notemaker": {
    "command": "npx",
    "args": ["-y", "mcp-remote", "${B}/api/mcp", "--header", "Authorization: Bearer af_YOUR_KEY"] } } }`}</Code>
          <Code lang="json" title="Cursor">{`// Cursor → ~/.cursor/mcp.json
{ "mcpServers": { "notemaker": { "url": "${B}/api/mcp", "headers": { "Authorization": "Bearer af_YOUR_KEY" } } } }`}</Code>
          <P>Anything else that speaks MCP over HTTP works the same way. You can also test by hand:</P>
          <Code lang="bash" title="Test with curl">{`curl ${B}/api/mcp -H "Authorization: Bearer af_YOUR_KEY" -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`}</Code>
          <H3>Tools</H3>
          <div className="my-5 overflow-x-auto rounded-xl border border-border"><table className="w-full text-sm"><thead><tr className="border-b border-border bg-white/[0.03] text-left text-xs text-muted-foreground"><th scope="col" className="px-4 py-2.5 font-medium">Tool</th><th scope="col" className="px-4 py-2.5 font-medium">What it does</th></tr></thead><tbody className="divide-y divide-border">{toolList().map((t) => <tr key={t.name}><td className="whitespace-nowrap px-4 py-2.5 align-top"><code className={code}>{t.name}</code></td><td className="px-4 py-2.5 text-[13px] leading-6 text-muted-foreground">{t.description}</td></tr>)}</tbody></table></div>
          <H3>Things to ask</H3>
          <ul className="my-4 list-disc space-y-2.5 pl-5 text-[15px] leading-7 text-muted-foreground marker:text-white/30"><li>&quot;What&apos;s overdue, and who owns it?&quot;</li><li>&quot;Summarize the last three meetings and list open questions.&quot;</li><li>&quot;Create a high-priority task for priya@acme.com to send the Q3 deck by Friday.&quot;</li><li>&quot;Here&apos;s a transcript… extract the action items.&quot;</li></ul>

          <H2 id="limits" icon={ShieldCheck} eyebrow="Operations">Roles, limits and security</H2>
          <ul className="my-4 list-disc space-y-2.5 pl-5 text-[15px] leading-7 text-muted-foreground marker:text-white/30">
            <li><b className="text-foreground">Roles</b>: Admin (everything, incl. integrations, keys, billing), Member (edit tasks, add meetings), Viewer (read only).</li>
            <li><b className="text-foreground">Plans</b>: Free = 1 user, 1 recording hour and 5 AI questions a month; Pro (₹999) = 1 user, 8 hours, 100 questions; Team Pro (₹2,999) = 5 users, 25 shared hours, 500 shared questions, automations and team analytics. See <Link className={link} href="/pricing">pricing</Link>.</li>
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
