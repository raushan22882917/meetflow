"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, X } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

export type DrawerTask = { id: string; title: string; description: string | null; status: string; priority: "LOW" | "MEDIUM" | "HIGH"; due: string | null; ownerId: string | null; project: string | null; recurrence: string | null; meeting: string | null; sourceQuote: string | null };
type Member = { id: string; name: string };
type C = { id: string; body: string; author: string; createdAt: string; mine: boolean };

/** Side panel with everything about one task: edit it, see where it came from, and discuss it. */
export function TaskDrawer({ task, members, projects, canEdit, onClose }: { task: DrawerTask; members: Member[]; projects: string[]; canEdit: boolean; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState(task);
  const [busy, setBusy] = useState(false);
  const [comments, setComments] = useState<C[]>([]);
  const [text, setText] = useState("");
  useEffect(() => setF(task), [task]);
  const load = async () => { const r = await fetch(`/api/comments?taskId=${task.id}`); if (r.ok) setComments((await r.json()).comments); };
  useEffect(() => { load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);

  async function save() {
    setBusy(true);
    const r = await fetch(`/api/tasks/${task.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: f.title, description: f.description || null, ownerId: f.ownerId || null, due: f.due || null, priority: f.priority, project: f.project || null, recurrence: f.recurrence || null, status: f.status }) });
    setBusy(false);
    if (!r.ok) return toast((await r.json().catch(() => ({}))).error ?? "Could not save the task.", "error");
    toast("Task saved");
    router.refresh();
  }
  async function remove() {
    if (!confirm("Delete this task? This can't be undone.")) return;
    const r = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (!r.ok) return toast("Could not delete the task.", "error");
    toast("Task deleted");
    onClose();
    router.refresh();
  }
  async function comment(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const r = await fetch("/api/comments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ taskId: task.id, body: text }) });
    if (!r.ok) return toast((await r.json().catch(() => ({}))).error ?? "Could not post the comment.", "error");
    setText(""); load();
  }
  const ro = !canEdit;

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Task details">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <span className="eyebrow">Task</span>
          <div className="flex items-center gap-1">
            {canEdit && <button onClick={remove} aria-label="Delete task" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-red-400"><Trash2 className="h-4 w-4" /></button>}
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} disabled={ro} aria-label="Title" className="w-full rounded-md border border-transparent bg-transparent px-1 py-1 font-display text-xl hover:border-border focus:border-border focus:outline-none" />
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Status</Label><Select value={f.status} disabled={ro} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option><option value="DONE">Done</option></Select></div>
            <div><Label>Priority</Label><Select value={f.priority} disabled={ro} onChange={(e) => setF({ ...f, priority: e.target.value as DrawerTask["priority"] })}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></Select></div>
            <div><Label>Owner</Label><Select value={f.ownerId ?? ""} disabled={ro} onChange={(e) => setF({ ...f, ownerId: e.target.value || null })}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></div>
            <div><Label>Due</Label><Input type="date" value={f.due ?? ""} disabled={ro} onChange={(e) => setF({ ...f, due: e.target.value || null })} /></div>
            <div><Label>Project</Label><Input list="drawer-projects" value={f.project ?? ""} disabled={ro} onChange={(e) => setF({ ...f, project: e.target.value || null })} placeholder="None" /><datalist id="drawer-projects">{projects.map((p) => <option key={p} value={p} />)}</datalist></div>
            <div><Label>Repeats</Label><Select value={f.recurrence ?? ""} disabled={ro} onChange={(e) => setF({ ...f, recurrence: e.target.value || null })}><option value="">Never</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></Select></div>
          </div>
          <div><Label>Details</Label><textarea value={f.description ?? ""} disabled={ro} onChange={(e) => setF({ ...f, description: e.target.value })} rows={4} placeholder="Add details…" className="w-full rounded-md border border-border bg-background p-2 text-sm" /></div>
          {(task.meeting || task.sourceQuote) && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
              {task.meeting && <div className="mb-1 text-muted-foreground">From meeting: <span className="text-foreground">{task.meeting}</span></div>}
              {task.sourceQuote && <p className="italic text-muted-foreground">“{task.sourceQuote}”</p>}
            </div>
          )}
          <div className="space-y-2 border-t border-border pt-4">
            <div className="eyebrow">Discussion ({comments.length})</div>
            {comments.map((c) => <div key={c.id} className="rounded-md border border-border p-2.5"><div className="flex justify-between text-xs text-muted-foreground"><span className="font-medium text-foreground">{c.author}</span><span>{new Date(c.createdAt).toLocaleDateString()}</span></div><p className="mt-1 whitespace-pre-line">{c.body}</p></div>)}
            {canEdit && <form onSubmit={comment} className="flex gap-2"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Comment. Use @name to notify." className="h-9 flex-1 rounded-md border border-border bg-background px-2 text-sm" aria-label="Comment" /><Button disabled={!text.trim()}>Post</Button></form>}
          </div>
        </div>
        {canEdit && <div className="flex justify-end gap-2 border-t border-border px-5 py-3"><Button variant="ghost" onClick={onClose}>Close</Button><Button onClick={save} disabled={busy || !f.title.trim()}>{busy ? "Saving…" : "Save changes"}</Button></div>}
      </aside>
    </div>
  );
}
