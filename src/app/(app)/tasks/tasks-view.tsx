"use client";
import { useState } from "react";
import { Badge, priorityTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";

type T = { id: string; title: string; status: string; priority: "LOW" | "MEDIUM" | "HIGH"; due: string | null; owner: string | null; meeting: string | null; link: { provider: string; url: string | null } | null };
const COLS = [["TODO", "To do"], ["IN_PROGRESS", "In progress"], ["DONE", "Done"]] as const;

export function TasksView({ tasks: initial, view, canEdit }: { tasks: T[]; view: "board" | "table"; canEdit: boolean }) {
  const [tasks, setTasks] = useState(initial);
  const today = new Date().toISOString().slice(0, 10);
  async function move(id: string, status: string) {
    const prev = tasks;
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status } : t)));
    const r = await fetch(`/api/tasks/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
    if (!r.ok) setTasks(prev);
  }
  const statusSelect = (t: T) => (
    <Select className="h-7 w-32 text-xs" disabled={!canEdit} value={t.status} onChange={(e) => move(t.id, e.target.value)}>
      {COLS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </Select>
  );
  const overdue = (t: T) => t.due && t.due < today && t.status !== "DONE";

  if (view === "table")
    return (
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-muted-foreground"><tr>{["Task", "Owner", "Due", "Priority", "Meeting", "Status", "Synced"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {tasks.map((t) => (
              <tr key={t.id}>
                <td className="p-3 font-medium">{t.title}</td><td className="p-3">{t.owner ?? "—"}</td>
                <td className="p-3">{t.due ? <Badge tone={overdue(t) ? "red" : "gray"}>{t.due}</Badge> : "—"}</td>
                <td className="p-3"><Badge tone={priorityTone[t.priority]}>{t.priority.toLowerCase()}</Badge></td>
                <td className="p-3 text-muted-foreground">{t.meeting ?? "—"}</td><td className="p-3">{statusSelect(t)}</td>
                <td className="p-3">{t.link ? <a className="text-primary" href={t.link.url ?? "#"} target="_blank">{t.link.provider}</a> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!tasks.length && <p className="p-8 text-center text-sm text-muted-foreground">No tasks match.</p>}
      </Card>
    );

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {COLS.map(([v, label]) => (
        <div key={v} className="rounded-lg bg-muted p-2">
          <h3 className="mb-2 px-1 text-xs font-semibold uppercase text-muted-foreground">{label} · {tasks.filter((t) => t.status === v).length}</h3>
          <div className="space-y-2">
            {tasks.filter((t) => t.status === v).map((t) => (
              <Card key={t.id} className="p-3 text-sm">
                <div className="font-medium">{t.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  <span>{t.owner ?? "Unassigned"}</span>{t.due && <Badge tone={overdue(t) ? "red" : "gray"}>{t.due}</Badge>}<Badge tone={priorityTone[t.priority]}>{t.priority.toLowerCase()}</Badge>
                </div>
                <div className="mt-2">{statusSelect(t)}</div>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
