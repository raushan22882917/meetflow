"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { fmtTimestamp } from "@/lib/utils";

type T = { id: string; title: string; ownerId: string | null; ownerName: string | null; due: string | null; priority: "LOW" | "MEDIUM" | "HIGH"; confidence: number; needsReview: boolean; sourceQuote: string | null; timestamp: number | null; meetingId: string | null; meetingTitle: string };
type M = { id: string; name: string };

export function ReviewList({ initial, members, canEdit }: { initial: T[]; members: M[]; canEdit: boolean }) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initial);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const call = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    setBusy(false);
    if (!r.ok) alert((await r.json().catch(() => ({}))).error ?? "Request failed");
    return r.ok;
  };
  const drop = (ids: string[]) => { setTasks((t) => t.filter((x) => !ids.includes(x.id))); setSel(new Set()); router.refresh(); };
  const edit = (id: string, patch: Partial<T>, api: Record<string, unknown>) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch, needsReview: patch.needsReview ?? t.needsReview } : t)));
    call(`/api/tasks/${id}`, "PATCH", api);
  };
  const bulk = async (action: "approve" | "reject" | "delete") => {
    const ids = [...sel];
    if (ids.length && (await call("/api/tasks/bulk", "POST", { ids, action }))) drop(ids);
  };

  if (!tasks.length) return <Card className="p-10 text-center text-muted-foreground">Nothing to review 🎉</Card>;
  const groups = Object.entries(tasks.reduce<Record<string, T[]>>((a, t) => ((a[t.meetingTitle] ??= []).push(t), a), {}));
  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="sticky top-0 z-10 flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sel.size === tasks.length} onChange={(e) => setSel(e.target.checked ? new Set(tasks.map((t) => t.id)) : new Set())} /> Select all</label>
          <span className="text-sm text-muted-foreground">{sel.size} selected</span>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="success" disabled={!sel.size || busy} onClick={() => bulk("approve")}>Approve</Button>
            <Button size="sm" variant="outline" disabled={!sel.size || busy} onClick={() => bulk("reject")}>Reject</Button>
            <Button size="sm" variant="destructive" disabled={!sel.size || busy} onClick={() => bulk("delete")}>Delete</Button>
          </div>
        </div>
      )}
      {groups.map(([title, items]) => (
        <section key={title}>
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{title}</h2>
          <div className="space-y-2">
            {items!.map((t) => (
              <Card key={t.id} className={`p-3 ${t.needsReview ? "border-amber-500/30" : ""}`}>
                <div className="flex items-start gap-3">
                  {canEdit && <input type="checkbox" className="mt-2" checked={sel.has(t.id)} onChange={(e) => setSel((s) => { const n = new Set(s); e.target.checked ? n.add(t.id) : n.delete(t.id); return n; })} />}
                  <div className="min-w-0 flex-1 space-y-2">
                    <Input defaultValue={t.title} disabled={!canEdit} onBlur={(e) => e.target.value !== t.title && edit(t.id, { title: e.target.value }, { title: e.target.value })} className="font-medium" />
                    <div className="flex flex-wrap items-center gap-2">
                      <Select className="w-44" value={t.ownerId ?? ""} disabled={!canEdit} onChange={(e) => edit(t.id, { ownerId: e.target.value || null, needsReview: !e.target.value || !t.due }, { ownerId: e.target.value || null })}>
                        <option value="">Unassigned{t.ownerName ? ` (“${t.ownerName}”?)` : ""}</option>
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </Select>
                      <Input type="date" className="w-40" disabled={!canEdit} value={t.due?.slice(0, 10) ?? ""} onChange={(e) => edit(t.id, { due: e.target.value || null, needsReview: !t.ownerId || !e.target.value }, { due: e.target.value || null })} />
                      <Select className="w-28" value={t.priority} disabled={!canEdit} onChange={(e) => edit(t.id, { priority: e.target.value as T["priority"] }, { priority: e.target.value })}>
                        <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
                      </Select>
                      {t.needsReview && <Badge tone="amber">Owner or deadline unclear</Badge>}
                      <Badge tone={t.confidence >= 0.8 ? "green" : t.confidence >= 0.5 ? "blue" : "amber"}>{Math.round(t.confidence * 100)}% sure</Badge>
                    </div>
                    {t.sourceQuote && <p className="border-l-2 border-border pl-2 text-xs italic text-muted-foreground">“{t.sourceQuote}” {t.timestamp != null && <span>@ {fmtTimestamp(t.timestamp)}</span>}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="success" disabled={busy} onClick={async () => (await call(`/api/tasks/${t.id}`, "PATCH", { status: "TODO" })) && drop([t.id])}>Approve</Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={async () => (await call(`/api/tasks/${t.id}`, "DELETE")) && drop([t.id])}>Delete</Button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
