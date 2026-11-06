"use client";
import { useEffect, useState } from "react";
import { Badge, priorityTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useRouter, useSearchParams } from "next/navigation";
import { TaskDrawer, type DrawerTask } from "./task-drawer";
import { toast } from "@/lib/toast";
import { ListTodo, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui/app-ui";

type Member = { id: string; name: string };
type T = { description?: string | null; sourceQuote?: string | null; recurrence?: string | null; ownerId: string | null; project: string | null; id: string; title: string; status: string; priority: "LOW" | "MEDIUM" | "HIGH"; due: string | null; owner: string | null; meeting: string | null; link: { provider: string; url: string | null } | null };
const COLS = [["TODO", "To do"], ["IN_PROGRESS", "In progress"], ["DONE", "Done"]] as const;
const DOT: Record<string, string> = { TODO: "bg-white/40", IN_PROGRESS: "bg-sky-400", DONE: "bg-emerald-400" };

function NewTask({ members, projects, autoOpen }: { members: Member[]; projects: string[]; autoOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(!!autoOpen);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = { recurrence: String(f.get("recurrence") || "") || null, title: String(f.get("title")), owner_id: String(f.get("owner") || "") || null, due_date: String(f.get("due") || "") || undefined, priority: String(f.get("priority")), project: String(f.get("project") || "") || null };
    setBusy(true); setErr("");
    const r = await fetch("/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) return setErr("Could not create the task.");
    toast("Task created"); setOpen(false); router.refresh();
  }
  if (!open) return <button onClick={() => setOpen(true)} className="mb-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-md transition-colors hover:bg-primary/90"><Plus className="h-4 w-4" />New task</button>;
  return (
    <Card className="mb-5 p-4 sm:p-5">
      <p className="mb-3 text-sm font-semibold">New task</p>
      <form onSubmit={submit} className="grid gap-2 text-sm md:grid-cols-6">
        <Input name="title" required placeholder="What needs to be done?" className="md:col-span-6" />
        <Select name="owner" defaultValue=""><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
        <Input name="due" type="date" />
        <Select name="priority" defaultValue="MEDIUM"><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></Select>
        <Input name="project" list="projects" placeholder="Project (optional)" className="md:col-span-2" />
        <Select name="recurrence" defaultValue="" aria-label="Repeat"><option value="">Does not repeat</option><option value="daily">Repeats daily</option><option value="weekly">Repeats weekly</option><option value="monthly">Repeats monthly</option></Select>
        <datalist id="projects">{projects.map((p) => <option key={p} value={p} />)}</datalist>
        <div className="flex gap-2"><button disabled={busy} className="h-9 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90">Add</button><button type="button" onClick={() => setOpen(false)} className="h-9 px-2 text-muted-foreground">Cancel</button></div>
        {err && <p className="text-xs text-red-500 md:col-span-6">{err}</p>}
      </form>
    </Card>
  );
}

export function TasksView({ tasks: initial, view, canEdit, members, projects }: { tasks: T[]; view: "board" | "table"; canEdit: boolean; members: Member[]; projects: string[] }) {
  const [tasks, setTasks] = useState(initial);
  const sp = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(sp.get("open"));
  useEffect(() => setTasks(initial), [initial]);
  const drawerTask = tasks.find((t) => t.id === openId);
  async function assign(id: string, ownerId: string) {
    const prev = tasks;
    const name = members.find((m) => m.id === ownerId)?.name ?? null;
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ownerId: ownerId || null, owner: name } : t)));
    const r = await fetch(`/api/tasks/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ownerId: ownerId || null }) });
    if (!r.ok) setTasks(prev);
  }
  const ownerSelect = (t: T) => (
    <Select className="h-7 w-36 text-xs" disabled={!canEdit} value={t.ownerId ?? ""} onChange={(e) => assign(t.id, e.target.value)}>
      <option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </Select>
  );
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

  const drawerEl = drawerTask ? <TaskDrawer canEdit={canEdit} members={members} projects={projects} onClose={() => setOpenId(null)} task={{ id: drawerTask.id, title: drawerTask.title, description: drawerTask.description ?? null, status: drawerTask.status, priority: drawerTask.priority, due: drawerTask.due, ownerId: drawerTask.ownerId, project: drawerTask.project, recurrence: drawerTask.recurrence ?? null, meeting: drawerTask.meeting, sourceQuote: drawerTask.sourceQuote ?? null } as DrawerTask} /> : null;
  const head = canEdit ? <NewTask members={members} projects={projects} autoOpen={sp.get("new") === "1"} /> : null;
  if (view === "table")
    return (<>{head}{drawerEl}
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-border bg-white/[0.02] text-left text-xs text-muted-foreground"><tr>{["Task", "Project", "Owner", "Due", "Priority", "Meeting", "Status", "Synced"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {tasks.map((t) => (
              <tr key={t.id} className="transition-colors hover:bg-white/[0.02]">
                <td className="p-3 font-medium"><button className="text-left hover:underline" onClick={() => setOpenId(t.id)}>{t.title}</button></td><td className="p-3 text-muted-foreground">{t.project ?? "—"}</td><td className="p-3">{ownerSelect(t)}</td>
                <td className="p-3">{t.due ? <Badge tone={overdue(t) ? "red" : "gray"}>{t.due}</Badge> : "—"}</td>
                <td className="p-3"><Badge tone={priorityTone[t.priority]}>{t.priority.toLowerCase()}</Badge></td>
                <td className="p-3 text-muted-foreground">{t.meeting ?? "—"}</td><td className="p-3">{statusSelect(t)}</td>
                <td className="p-3">{t.link ? <a className="text-brand hover:underline" href={t.link.url ?? "#"} target="_blank">{t.link.provider}</a> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!tasks.length && <EmptyState icon={ListTodo} title="No tasks match" body="Clear a filter, or add a task above." />}
      </Card></>
    );

  return (<>{head}{drawerEl}
    <div className="grid gap-4 md:grid-cols-3">
      {COLS.map(([v, label]) => {
        const col = tasks.filter((t) => t.status === v);
        return (
          <section key={v} aria-label={label} className="flex min-w-0 flex-col rounded-2xl border border-border bg-card/30 p-2.5">
            <h3 className="mb-2.5 flex items-center gap-2 px-1.5 pt-1 text-sm font-medium">
              <span className={`h-2 w-2 rounded-full ${DOT[v]}`} aria-hidden />{label}
              <span className="ml-auto rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{col.length}</span>
            </h3>
            <div className="space-y-2">
              {col.map((t) => (
                <Card key={t.id} className={`card-lift p-3.5 text-sm hover:bg-card ${overdue(t) ? "border-red-400/25" : ""}`}>
                  <button className="text-left font-medium leading-snug hover:underline" onClick={() => setOpenId(t.id)}>{t.title}</button>
                  {t.meeting && <p className="mt-1 truncate text-xs text-muted-foreground">From {t.meeting}</p>}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    <Badge tone={priorityTone[t.priority]}>{t.priority[0] + t.priority.slice(1).toLowerCase()}</Badge>
                    {t.due && <Badge tone={overdue(t) ? "red" : "gray"}>{overdue(t) ? "Overdue · " : "Due "}{t.due}</Badge>}
                    {t.project && <Badge tone="gray">{t.project}</Badge>}{t.recurrence && <Badge tone="gray">↻ {t.recurrence}</Badge>}
                    {t.link && <Badge tone="violet">{t.link.provider}</Badge>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">{ownerSelect(t)}{statusSelect(t)}</div>
                </Card>
              ))}
              {!col.length && <p className="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-xs text-muted-foreground">{v === "DONE" ? "Finished tasks land here" : "Nothing here"}</p>}
            </div>
          </section>
        );
      })}
    </div></>
  );
}
