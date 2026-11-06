"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/app-ui";
import { KeyRound, Webhook } from "lucide-react";

type Key = { id: string; name: string; prefix: string; scopes: string[]; lastUsedAt: string | null; createdAt: string };
type Hook = { id: string; url: string; secret: string; events: string[]; active: boolean; lastStatus: number | null; lastAt: string | null; failures: number };
const EVENTS = ["meeting.processed", "task.created", "task.updated", "task.completed"];

const copy = (t: string) => navigator.clipboard?.writeText(t);

export function DevelopersView({ admin, base, keys, hooks }: { admin: boolean; base: string; keys: Key[]; hooks: Hook[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [scope, setScope] = useState("read");
  const [fresh, setFresh] = useState("");
  const [url, setUrl] = useState("");
  const [evs, setEvs] = useState<string[]>(EVENTS);
  const [msg, setMsg] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [tool, setTool] = useState("claude-code");

  async function call(u: string, method: string, body?: object) {
    setMsg("");
    const r = await fetch(u, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setMsg(j.error ?? "Failed");
    router.refresh();
    return r.ok ? j : null;
  }
  const keyForSnippet = fresh || "af_YOUR_KEY";
  const snippets: Record<string, string> = {
    "claude-code": `claude mcp add --transport http notemaker ${base}/api/mcp \\\n  --header "Authorization: Bearer ${keyForSnippet}"`,
    "claude-desktop": `{\n  "mcpServers": {\n    "notemaker": {\n      "command": "npx",\n      "args": ["-y", "mcp-remote", "${base}/api/mcp",\n               "--header", "Authorization: Bearer ${keyForSnippet}"]\n    }\n  }\n}`,
    cursor: `{\n  "mcpServers": {\n    "notemaker": {\n      "url": "${base}/api/mcp",\n      "headers": { "Authorization": "Bearer ${keyForSnippet}" }\n    }\n  }\n}`,
    curl: `curl -s ${base}/api/v1/tasks?status=TODO \\\n  -H "Authorization: Bearer ${keyForSnippet}"`,
  };

  return (
    <div className="max-w-3xl space-y-5">
      <Card><CardBody className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div><div className="font-medium">Base URL</div><code className="text-xs">{base}/api/v1</code></div>
        <div className="flex gap-2"><Button size="sm" variant="outline" asChild><Link href="/docs">Read the docs</Link></Button><Button size="sm" variant="outline" asChild><a href="/api/v1/openapi.json" target="_blank">OpenAPI spec</a></Button></div>
      </CardBody></Card>

      {!admin && <p className="rounded-md border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-300">Only workspace admins can manage API keys and webhooks.</p>}

      {admin && (
        <>
          <Card>
            <CardHeader><CardTitle>API keys</CardTitle></CardHeader>
            <CardBody className="space-y-3">
              {fresh && (
                <div className="rounded-md border border-emerald-500/30 border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm">
                  <div className="font-medium text-emerald-400">Copy your key now. It won&apos;t be shown again.</div>
                  <div className="mt-1 flex gap-2"><code className="break-all text-xs">{fresh}</code><Button size="sm" variant="outline" onClick={() => copy(fresh)}>Copy</Button></div>
                </div>
              )}
              <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const j = await call("/api/keys", "POST", { name, scopes: scope === "write" ? ["read", "write"] : ["read"] }); if (j) { setFresh(j.key); setName(""); } }}>
                <div className="flex-1"><Label>Key name</Label><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Internal dashboard" /></div>
                <div><Label>Access</Label><Select value={scope} onChange={(e) => setScope(e.target.value)}><option value="read">Read only</option><option value="write">Read + write</option></Select></div>
                <Button>Create key</Button>
              </form>
              <div className="divide-y divide-border rounded-md border border-border text-sm">
                {keys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between p-3">
                    <div><div className="font-medium">{k.name} <Badge tone={k.scopes.includes("write") ? "amber" : "gray"}>{k.scopes.includes("write") ? "read+write" : "read"}</Badge></div><div className="text-xs text-muted-foreground"><code>{k.prefix}…</code> · {k.lastUsedAt ? `used ${new Date(k.lastUsedAt).toLocaleString()}` : "never used"}</div></div>
                    <Button size="sm" variant="ghost" onClick={() => confirm(`Revoke "${k.name}"? Apps using it will stop working.`) && call(`/api/keys?id=${k.id}`, "DELETE")}>Revoke</Button>
                  </div>
                ))}
                {!keys.length && <EmptyState icon={KeyRound} title="No API keys yet" body="Create a key to use the REST API or connect an AI assistant through MCP." className="py-8" />}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader><CardTitle>Webhooks</CardTitle></CardHeader>
            <CardBody className="space-y-3">
              <p className="text-xs text-muted-foreground">We POST signed JSON to your URL when things happen. Verify the <code>X-Webhook-Signature</code> header with the endpoint secret (see docs).</p>
              <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await call("/api/webhook-endpoints", "POST", { url, events: evs })) setUrl(""); }}>
                <div><Label>Endpoint URL (https)</Label><Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourapp.com/hooks/notemaker" /></div>
                <div className="flex flex-wrap gap-3 text-xs">{EVENTS.map((ev) => <label key={ev}><input type="checkbox" checked={evs.includes(ev)} onChange={(e) => setEvs(e.target.checked ? [...evs, ev] : evs.filter((x) => x !== ev))} /> {ev}</label>)}</div>
                <Button disabled={!evs.length}>Add endpoint</Button>
              </form>
              <div className="divide-y divide-border rounded-md border border-border text-sm">
                {hooks.map((h) => (
                  <div key={h.id} className="space-y-1 p-3">
                    <div className="flex items-center justify-between gap-2"><code className="truncate text-xs">{h.url}</code>
                      <div className="flex shrink-0 gap-1">
                        <Button size="sm" variant="outline" onClick={async () => { const j = await call("/api/webhook-endpoints", "PATCH", { id: h.id, test: true }); setMsg(j?.ok ? "Test delivered ✓" : "Test failed. Is your endpoint returning 2xx?"); }}>Send test</Button>
                        <Button size="sm" variant="ghost" onClick={() => call("/api/webhook-endpoints", "PATCH", { id: h.id, active: !h.active })}>{h.active ? "Pause" : "Resume"}</Button>
                        <Button size="sm" variant="ghost" onClick={() => confirm("Delete this endpoint?") && call(`/api/webhook-endpoints?id=${h.id}`, "DELETE")}>Delete</Button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge tone={!h.active ? "red" : h.lastStatus && h.lastStatus < 300 ? "green" : "gray"}>{!h.active ? "disabled (too many failures)" : h.lastStatus ? `last: ${h.lastStatus}` : "no deliveries yet"}</Badge>
                      <span>{h.events.join(", ")}</span>
                      <button className="text-xs font-medium text-brand hover:underline" onClick={() => setShown(shown === h.id ? null : h.id)}>{shown === h.id ? "hide secret" : "show secret"}</button>
                    </div>
                    {shown === h.id && <code className="block break-all rounded bg-muted p-2 text-xs">{h.secret}</code>}
                  </div>
                ))}
                {!hooks.length && <EmptyState icon={Webhook} title="No webhook endpoints yet" body="Add an HTTPS URL to get signed events when tasks change." className="py-8" />}
              </div>
            </CardBody>
          </Card>
        </>
      )}

      <Card>
        <CardHeader><CardTitle>Connect an AI assistant (MCP)</CardTitle></CardHeader>
        <CardBody className="space-y-3">
          <p className="text-sm text-muted-foreground">Let Claude, Cursor or any MCP client read and manage your tasks. Endpoint: <code className="text-xs">{base}/api/mcp</code>. Use an API key from above; <b>read-only</b> keys can browse, <b>read + write</b> keys can create and complete tasks.</p>
          <div className="flex gap-1 text-xs">{[["claude-code", "Claude Code"], ["claude-desktop", "Claude Desktop"], ["cursor", "Cursor"], ["curl", "REST (curl)"]].map(([k, l]) => <button key={k} onClick={() => setTool(k)} className={`rounded-md border px-3 py-1 ${tool === k ? "bg-primary text-primary-foreground" : ""}`}>{l}</button>)}</div>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{snippets[tool]}</pre>
          <Button size="sm" variant="outline" onClick={() => copy(snippets[tool])}>Copy</Button>
        </CardBody>
      </Card>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
    </div>
  );
}
