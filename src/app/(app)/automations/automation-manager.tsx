"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { TEMPLATES } from "@/lib/ai/templates";

type Item = { id: string; name: string; enabled: boolean; trigger: string; conditions: Record<string, unknown>; actions: { type: string }[]; runs: { id: string; status: string; detail: string | null; at: string }[] };
type Member = { id: string; name: string };
type Act = { type: "email" | "inbox" | "webhook" | "create_task"; to: "organizer" | "owner" | "members"; subject: string; body: string; text: string; url: string; title: string; ownerId: string; dueInDays: string };
const blank = (): Act => ({ type: "email", to: "organizer", subject: "Recap: {{meeting.title}}", body: "{{meeting.summary}}", text: "{{meeting.title}} is ready: {{meeting.tasks}} tasks", url: "", title: "Follow up: {{meeting.title}}", ownerId: "", dueInDays: "3" });
const toApi = (a: Act) => a.type === "email" ? { type: "email", to: a.to, subject: a.subject, body: a.body } : a.type === "inbox" ? { type: "inbox", to: a.to, text: a.text } : a.type === "webhook" ? { type: "webhook", url: a.url } : { type: "create_task", title: a.title, ownerId: a.ownerId || null, dueInDays: a.dueInDays ? Number(a.dueInDays) : undefined };
const TRIG = { "meeting.processed": "A meeting finishes processing", "task.created": "A task is approved" } as const;
const tone = { ok: "green", error: "red", skipped: "gray" } as const;

export function AutomationManager({ items, members, isAdmin }: { items: Item[]; members: Member[]; isAdmin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<keyof typeof TRIG>("meeting.processed");
  const [types, setTypes] = useState<string[]>([]);
  const [keywords, setKeywords] = useState("");
  const [minTasks, setMinTasks] = useState("");
  const [unassigned, setUnassigned] = useState(false);
  const [priority, setPriority] = useState("");
  const [acts, setActs] = useState<Act[]>([blank()]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const up = (i: number, p: Partial<Act>) => setActs((a) => a.map((x, k) => (k === i ? { ...x, ...p } : x)));

  async function save() {
    setErr("");
    const conditions: Record<string, unknown> = {};
    if (trigger === "meeting.processed") {
      if (types.length) conditions.meetingTypes = types;
      if (keywords.trim()) conditions.keywords = keywords.split(",").map((k) => k.trim()).filter(Boolean);
      if (minTasks) conditions.minTasks = Number(minTasks);
      if (unassigned) conditions.hasUnassigned = true;
    } else if (priority) conditions.priority = priority;
    const r = await fetch("/api/automations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, trigger, conditions, actions: acts.map(toApi) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error ?? "Check the fields and try again.");
    setOpen(false); setName(""); setActs([blank()]); router.refresh();
  }
  const call = async (id: string, method: string, body?: object) => fetch(`/api/automations/${id}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

  return (
    <div className="max-w-3xl space-y-4">
      {isAdmin && !open && <Button onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" />New automation</Button>}
      {open && (
        <Card className="space-y-4 p-5 text-sm">
          <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Email me when a sales call ends" maxLength={80} /></div>
          <div><Label>When</Label><Select value={trigger} onChange={(e) => setTrigger(e.target.value as keyof typeof TRIG)}>{Object.entries(TRIG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
          <fieldset className="space-y-2 rounded-lg border border-border p-3"><legend className="px-1 text-xs text-muted-foreground">Only if (all optional)</legend>
            {trigger === "meeting.processed" ? (
              <>
                <div className="flex flex-wrap gap-1.5">{Object.entries(TEMPLATES).map(([k, v]) => <button type="button" key={k} onClick={() => setTypes((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]))} className={`rounded-full border px-2.5 py-1 text-xs ${types.includes(k) ? "border-foreground bg-foreground text-background" : "border-border"}`}>{v.label}</button>)}</div>
                <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Someone says any of: pricing, competitor-x, refund" />
                <div className="flex items-center gap-3"><Input className="w-28" type="number" min={0} value={minTasks} onChange={(e) => setMinTasks(e.target.value)} placeholder="Min tasks" /><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={unassigned} onChange={(e) => setUnassigned(e.target.checked)} />Some task has no owner</label></div>
              </>
            ) : <Select value={priority} onChange={(e) => setPriority(e.target.value)}><option value="">Any priority</option><option value="HIGH">High priority only</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></Select>}
          </fieldset>
          <div className="space-y-3">
            <Label>Then</Label>
            {acts.map((a, i) => (
              <div key={i} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex items-center gap-2"><Select value={a.type} onChange={(e) => up(i, { type: e.target.value as Act["type"] })}><option value="email">Send an email</option><option value="inbox">Notify in the inbox</option><option value="webhook">Call a webhook</option><option value="create_task">Create a task</option></Select>{acts.length > 1 && <button aria-label="Remove action" onClick={() => setActs((x) => x.filter((_, k) => k !== i))} className="text-muted-foreground hover:text-foreground"><Trash2 className="h-4 w-4" /></button>}</div>
                {(a.type === "email" || a.type === "inbox") && <Select value={a.to} onChange={(e) => up(i, { to: e.target.value as Act["to"] })}><option value="organizer">The meeting organizer</option><option value="owner">The task owner</option><option value="members">Everyone in the workspace</option></Select>}
                {a.type === "email" && <><Input value={a.subject} onChange={(e) => up(i, { subject: e.target.value })} placeholder="Subject" /><textarea value={a.body} onChange={(e) => up(i, { body: e.target.value })} rows={3} className="w-full rounded-md border border-border bg-background p-2 text-sm" /></>}
                {a.type === "inbox" && <Input value={a.text} onChange={(e) => up(i, { text: e.target.value })} />}
                {a.type === "webhook" && <Input value={a.url} onChange={(e) => up(i, { url: e.target.value })} placeholder="https://hooks.example.com/..." />}
                {a.type === "create_task" && <div className="grid grid-cols-3 gap-2"><Input className="col-span-3" value={a.title} onChange={(e) => up(i, { title: e.target.value })} /><Select value={a.ownerId} onChange={(e) => up(i, { ownerId: e.target.value })}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select><Input type="number" min={0} value={a.dueInDays} onChange={(e) => up(i, { dueInDays: e.target.value })} placeholder="Due in days" /></div>}
              </div>
            ))}
            {acts.length < 5 && <button type="button" onClick={() => setActs([...acts, blank()])} className="text-xs underline underline-offset-4">Add another action</button>}
            <p className="text-xs text-muted-foreground">Placeholders: {"{{meeting.title}} {{meeting.summary}} {{meeting.tasks}} {{meeting.url}} {{task.title}} {{task.owner}} {{task.due}}"}</p>
          </div>
          {err && <p role="alert" className="text-xs text-red-400">{err}</p>}
          <div className="flex gap-2"><Button disabled={!name.trim()} onClick={save}>Save automation</Button><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
        </Card>
      )}
      {msg && <p role="status" className="rounded-md bg-muted p-2 text-xs">{msg}</p>}
      {items.map((a) => (
        <Card key={a.id} className="space-y-2 p-4 text-sm">
          <div className="flex items-start justify-between gap-3">
            <div><div className="font-medium">{a.name}</div><div className="text-xs text-muted-foreground">When {TRIG[a.trigger as keyof typeof TRIG]?.toLowerCase()} → {a.actions.map((x) => x.type.replace("_", " ")).join(", ")}</div></div>
            {isAdmin && (
              <div className="flex items-center gap-2">
                <button className="text-xs underline underline-offset-4" onClick={async () => { const r = await call(a.id, "POST"); const j = await r.json().catch(() => ({})); setMsg(r.ok ? `Test on your latest data: ${j.results?.[0]?.detail ?? "no result"}` : j.error ?? "Test failed"); }}>Test</button>
                <button role="switch" aria-checked={a.enabled} aria-label="Enabled" onClick={async () => { await call(a.id, "PATCH", { enabled: !a.enabled }); router.refresh(); }} className={`h-6 w-11 rounded-full transition-colors ${a.enabled ? "bg-primary" : "bg-muted-foreground/30"}`}><span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${a.enabled ? "translate-x-5" : "translate-x-0.5"}`} /></button>
                <button aria-label="Delete" className="text-muted-foreground hover:text-foreground" onClick={async () => { if (confirm(`Delete "${a.name}"?`)) { await call(a.id, "DELETE"); router.refresh(); } }}><Trash2 className="h-4 w-4" /></button>
              </div>
            )}
          </div>
          {a.runs.length > 0 && <ul className="space-y-1 border-t border-border pt-2 text-xs">{a.runs.map((r) => <li key={r.id} className="flex items-center gap-2"><Badge tone={tone[r.status as keyof typeof tone] ?? "gray"}>{r.status}</Badge><span className="flex-1 truncate text-muted-foreground">{r.detail}</span><span className="text-muted-foreground">{new Date(r.at).toLocaleString()}</span></li>)}</ul>}
        </Card>
      ))}
    </div>
  );
}
