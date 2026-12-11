"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Copy, ExternalLink, FileText, Link2, Maximize2, Minimize2, MoreHorizontal, Plus, Quote, Trash2, X } from "lucide-react";
import { BlockEditor } from "@/components/block-editor";
import { EMPTY_PAGE_BLOCK, type Block } from "@/lib/blocks";
import { effectiveStatus, getValue, orderedProps, randomId, type ChecklistItem, type PropDef, type Row } from "@/lib/task-db";
import { Initials } from "@/components/ui/app-ui";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Cell, fmtDate, Person } from "./cells";
import { MenuItem, MenuSep, PopButton, Popover, PropIcon } from "./ui";
import { api, useDb, type OpenMode } from "./store";
import { NewProperty } from "./toolbar";

type Comment = { id: string; body: string; author: string; createdAt: string; mine: boolean };
type Activity = { id: string; action: string; actor: string; createdAt: string; meta: { fields?: string[]; changes?: { field: string; from: unknown; to: unknown }[]; status?: string; via?: string; from?: string; title?: string } };

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
};

/* ---------- title ---------- */
function Title({ row, onEnter }: { row: Row; onEnter: () => void }) {
  const db = useDb();
  const [text, setText] = useState(row.title);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setText(row.title), [row.title]);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "0"; el.style.height = `${el.scrollHeight}px`; } }, [text]);
  // A brand-new task opens with its name selected, ready to type over.
  useEffect(() => { if ((!row.title || row.title === "Untitled") && db.canEdit) { ref.current?.focus(); ref.current?.select(); } }, [row.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => { const t = text.trim(); if (t && t !== row.title) db.update(row.id, { title: t }); else setText(row.title); };
  return (
    <textarea ref={ref} value={text} readOnly={!db.canEdit} rows={1} onChange={(e) => setText(e.target.value.replace(/\n/g, ""))} onBlur={commit} placeholder="Untitled" aria-label="Task name"
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); onEnter(); } }}
      className="w-full resize-none overflow-hidden bg-transparent text-[28px] font-bold leading-tight outline-none placeholder:text-muted-foreground/40 sm:text-[34px]" />
  );
}

/* ---------- properties ---------- */
function Properties({ row }: { row: Row }) {
  const db = useDb();
  const [showAll, setShowAll] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const list = orderedProps(db.props, { order: [], hidden: [] }).filter((p) => p.id !== "title");
  const empty = (p: PropDef) => { const v = getValue(row, p, db.ctx); return p.type !== "checkbox" && (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)); };
  const core = new Set(["status", "assignees", "due", "priority"]);
  const shown = showAll ? list : list.filter((p) => core.has(p.id) || !empty(p));
  const hiddenCount = list.length - shown.length;
  return (
    <div className="space-y-0.5 text-sm">
      {shown.map((p) => (
        <div key={p.id} className="flex min-h-[34px] items-start gap-2">
          <span className="flex w-32 shrink-0 items-center gap-2 pt-1.5 text-muted-foreground sm:w-40"><PropIcon type={p.type} /><span className="truncate">{p.name}</span></span>
          <Cell row={row} prop={p} wrap placeholder={p.readonly ? "" : "Empty"} className="min-h-[32px] flex-1 flex-wrap rounded-md px-1.5 py-1 hover:bg-white/[0.04]" />
        </div>
      ))}
      <div className="flex flex-wrap gap-1 pt-1">
        {hiddenCount > 0 && <button type="button" onClick={() => setShowAll(true)} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-muted-foreground hover:bg-white/[0.04]"><ChevronDown className="h-3.5 w-3.5" />{hiddenCount} more {hiddenCount === 1 ? "property" : "properties"}</button>}
        {showAll && <button type="button" onClick={() => setShowAll(false)} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-muted-foreground hover:bg-white/[0.04]"><ChevronRight className="h-3.5 w-3.5 -rotate-90" />Hide empty properties</button>}
        {db.canEdit && <button ref={addRef} type="button" onClick={() => setAdding(true)} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-muted-foreground hover:bg-white/[0.04]"><Plus className="h-3.5 w-3.5" />Add a property</button>}
        <Popover anchor={addRef} open={adding} onClose={() => setAdding(false)} width={280}><NewProperty onDone={() => { setAdding(false); setShowAll(true); }} /></Popover>
      </div>
    </div>
  );
}

/* ---------- sub-tasks ---------- */
function SubTasks({ row }: { row: Row }) {
  const db = useDb();
  const kids = db.rows.filter((r) => r.parentId === row.id).sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  const [text, setText] = useState("");
  const done = kids.filter((k) => effectiveStatus(k, db.statuses).group === "DONE").length;
  const statusProp = db.props.find((p) => p.id === "status")!;
  const assProp = db.props.find((p) => p.id === "assignees")!;
  const dueProp = db.props.find((p) => p.id === "due")!;
  const add = async () => {
    const t = text.trim(); if (!t) return;
    setText("");
    await db.create({ title: t, parentId: row.id, project: row.project ?? undefined, sortOrder: (kids[kids.length - 1]?.sortOrder ?? 0) + 1 });
  };
  return (
    <section aria-label="Sub-tasks">
      <div className="mb-1.5 flex items-center gap-2 text-sm font-medium">Sub-tasks {kids.length > 0 && <span className="text-xs font-normal text-muted-foreground">{done}/{kids.length} done</span>}</div>
      {kids.length > 0 && <div className="mb-1 h-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full bg-emerald-400/70 transition-all" style={{ width: `${(done / kids.length) * 100}%` }} /></div>}
      <div className="divide-y divide-white/[0.05]">
        {kids.map((k) => {
          const isDone = effectiveStatus(k, db.statuses).group === "DONE";
          return (
            <div key={k.id} className="group flex flex-wrap items-center gap-2 py-1.5">
              <button type="button" disabled={!db.canEdit} aria-label={isDone ? "Mark not done" : "Mark done"} onClick={() => { const t = db.statuses.find((s) => s.group === (isDone ? "TODO" : "DONE")); if (t) db.update(k.id, { statusKey: t.id }); }}
                className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full border", isDone ? "border-emerald-400 bg-emerald-400/80" : "border-white/30 hover:border-white/60")} />
              <button type="button" onClick={() => db.open(k.id)} className={cn("min-w-0 flex-1 truncate text-left text-sm hover:underline", isDone && "text-muted-foreground line-through")}>{k.title || "Untitled"}</button>
              <Cell row={k} prop={statusProp} className="min-h-0" />
              <Cell row={k} prop={assProp} className="min-h-0" placeholder="—" />
              <Cell row={k} prop={dueProp} className="min-h-0" placeholder="No date" />
            </div>
          );
        })}
      </div>
      {db.canEdit && <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder="+ Add a sub-task" aria-label="Add a sub-task" className="mt-1 h-8 w-full rounded-md bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground hover:bg-white/[0.03] focus:bg-white/[0.03]" />}
    </section>
  );
}

/* ---------- checklist ---------- */
function Checklist({ row }: { row: Row }) {
  const db = useDb();
  const items = row.checklist;
  const [text, setText] = useState("");
  const set = (c: ChecklistItem[]) => db.update(row.id, { checklist: c }, { label: "checklist" });
  const done = items.filter((i) => i.done).length;
  return (
    <section aria-label="Checklist">
      <div className="mb-1.5 flex items-center gap-2 text-sm font-medium">Checklist {items.length > 0 && <span className="text-xs font-normal text-muted-foreground">{done}/{items.length}</span>}</div>
      {items.map((it) => (
        <div key={it.id} className="group flex items-center gap-2 py-0.5">
          <input type="checkbox" checked={it.done} disabled={!db.canEdit} onChange={() => set(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))} className="h-4 w-4 accent-emerald-400" aria-label={it.text} />
          <input defaultValue={it.text} readOnly={!db.canEdit} aria-label="Checklist item" onBlur={(e) => { const t = e.target.value.trim(); if (t && t !== it.text) set(items.map((x) => (x.id === it.id ? { ...x, text: t } : x))); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); }}
            className={cn("h-7 min-w-0 flex-1 bg-transparent text-sm outline-none", it.done && "text-muted-foreground line-through")} />
          {db.canEdit && <button type="button" aria-label="Remove item" onClick={() => set(items.filter((x) => x.id !== it.id))} className="rounded p-1 text-muted-foreground opacity-0 hover:bg-white/10 group-hover:opacity-100 focus:opacity-100"><X className="h-3.5 w-3.5" /></button>}
        </div>
      ))}
      {db.canEdit && <input value={text} onChange={(e) => setText(e.target.value)} placeholder="+ Add an item" aria-label="Add a checklist item"
        onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { e.preventDefault(); set([...items, { id: randomId("c"), text: text.trim(), done: false }]); setText(""); } }}
        className="mt-0.5 h-8 w-full rounded-md bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground hover:bg-white/[0.03] focus:bg-white/[0.03]" />}
    </section>
  );
}

/* ---------- comments + activity ---------- */
function mentionToken(m: { name: string; email?: string | null }, members: { name: string }[]) {
  const first = m.name.split(/\s+/)[0];
  return members.filter((x) => x.name.split(/\s+/)[0].toLowerCase() === first.toLowerCase()).length === 1 ? first : m.email ?? first;
}
function renderBody(body: string) {
  return body.split(/(@[\p{L}\p{N}._+-]+(?:@[\w.-]+)?)/gu).map((part, i) => (part.startsWith("@") ? <span key={i} className="rounded bg-sky-400/15 px-0.5 text-sky-200">{part}</span> : part));
}

function Comments({ row }: { row: Row }) {
  const db = useDb();
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [mq, setMq] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const load = useCallback(async () => { try { setList((await api<{ comments: Comment[] }>(`/api/comments?taskId=${row.id}`, "GET")).comments); } catch { setList([]); } }, [row.id]);
  useEffect(() => { load(); }, [load]);
  const matches = mq === null ? [] : db.members.filter((m) => m.name.toLowerCase().includes(mq.toLowerCase()) || m.email?.toLowerCase().startsWith(mq.toLowerCase())).slice(0, 6);
  const onChange = (v: string, caret: number) => { setText(v); const m = /@([\p{L}\p{N}._+-]*)$/u.exec(v.slice(0, caret)); setMq(m ? m[1] : null); };
  const insert = (m: (typeof db.members)[number]) => {
    const el = ta.current; if (!el) return;
    const caret = el.selectionStart;
    const before = text.slice(0, caret).replace(/@([\p{L}\p{N}._+-]*)$/u, `@${mentionToken(m, db.members)} `);
    const v = before + text.slice(caret);
    setText(v); setMq(null);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(before.length, before.length); });
  };
  const post = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { const r = await api<{ mentioned: number }>("/api/comments", "POST", { taskId: row.id, body: text.trim() }); setText(""); load(); db.local(row.id, { comments: row.comments + 1 }); if (r.mentioned) toast(`Notified ${r.mentioned} ${r.mentioned === 1 ? "person" : "people"}`); }
    catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  };
  const remove = async (c: Comment) => { if (!confirm("Delete this comment?")) return; try { await api(`/api/comments/${c.id}`, "DELETE"); load(); db.local(row.id, { comments: Math.max(0, row.comments - 1) }); } catch (e) { toast((e as Error).message, "error"); } };
  const me = db.members.find((m) => m.id === db.ctx.me);
  return (
    <div className="space-y-3">
      {list === null ? <p className="text-sm text-muted-foreground">Loading…</p> : list.map((c) => (
        <div key={c.id} className="group flex gap-2.5">
          <Initials name={c.author} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2 text-sm"><span className="font-medium">{c.author}</span><span className="text-xs text-muted-foreground">{ago(c.createdAt)}</span>
              {c.mine && <button type="button" onClick={() => remove(c)} className="ml-auto text-xs text-muted-foreground opacity-0 hover:text-red-300 group-hover:opacity-100 focus:opacity-100">Delete</button>}</div>
            <p className="whitespace-pre-wrap break-words text-sm leading-6">{renderBody(c.body)}</p>
          </div>
        </div>
      ))}
      {db.canEdit && (
        <div className="relative flex gap-2.5">
          <Initials name={me?.name ?? "You"} className="mt-1.5" />
          <div className="flex-1 rounded-lg border border-white/10 bg-background focus-within:border-brand/50">
            <textarea ref={ta} value={text} rows={text.includes("\n") ? 3 : 1} onChange={(e) => onChange(e.target.value, e.target.selectionStart)} placeholder="Add a comment… use @ to mention" aria-label="Add a comment"
              onKeyDown={(e) => {
                if (mq !== null && matches.length && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); insert(matches[0]); return; }
                if (e.key === "Escape" && mq !== null) { e.stopPropagation(); setMq(null); return; }
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) { e.preventDefault(); post(); }
              }}
              className="block w-full resize-none bg-transparent px-3 py-2 text-sm outline-none" />
            {text.trim() && <div className="flex justify-end px-2 pb-2"><button type="button" disabled={busy} onClick={post} className="h-7 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90">{busy ? "Posting…" : "Comment"}</button></div>}
          </div>
          {mq !== null && matches.length > 0 && (
            <div className="absolute bottom-full left-8 z-10 mb-1 w-64 rounded-xl border border-white/10 bg-card p-1 shadow-2xl">
              {matches.map((m) => <button key={m.id} type="button" onMouseDown={(e) => { e.preventDefault(); insert(m); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/[0.06]"><Person id={m.id} members={db.members} /><span className="truncate text-xs text-muted-foreground">{m.email}</span></button>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const ACTION: Record<string, string> = {
  "task.created_api": "created this task", "task.approved": "approved this task", "task.rejected": "rejected this task", "task.reassigned": "changed the owner",
  "task.snoozed": "snoozed this task", "task.recurred": "created this repeat", "task.duplicated": "duplicated this from another task", "comment.added": "commented",
  "task.created": "created this task", "task.restored": "restored this task",
};
function describeValue(field: string, v: unknown, db: ReturnType<typeof useDb>): string {
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "empty";
  if (field === "assignees" || (Array.isArray(v) && db.members.some((m) => (v as string[]).includes(m.id)))) return (v as string[]).map((id) => db.members.find((m) => m.id === id)?.name ?? "someone").join(", ");
  if (field === "tags") return (v as string[]).map((id) => db.tags.find((t) => t.id === id)?.name ?? id).join(", ");
  if (field === "meeting") return db.meetings.find((m) => m.id === v)?.name ?? "a meeting";
  if (field === "parent") return db.rows.find((r) => r.id === v)?.title ?? "a task";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDate(v, !v.endsWith("T17:00:00.000Z"), db.ctx.tz);
  if (field === "priority" || field === "recurrence") return String(v).toLowerCase();
  if (typeof v === "boolean") return v ? "checked" : "unchecked";
  const prop = db.custom.find((p) => p.name === field);
  if (prop && (prop.type === "select" || prop.type === "multi_select")) return (Array.isArray(v) ? v : [v]).map((id) => prop.options.find((o) => o.id === id)?.name ?? id).join(", ");
  return String(v).slice(0, 80);
}

function ActivityList({ row }: { row: Row }) {
  const db = useDb();
  const [list, setList] = useState<Activity[] | null>(null);
  useEffect(() => { let on = true; api<{ activity: Activity[] }>(`/api/tasks/${row.id}/activity`, "GET").then((r) => on && setList(r.activity)).catch(() => on && setList([])); return () => { on = false; }; }, [row.id, row.updatedAt]);
  if (!list) return <p className="text-sm text-muted-foreground">Loading…</p>;
  // A status change is logged twice (the edit and lib/tasks setStatus); keep the edit, which names custom statuses.
  const edits = list.filter((a) => a.action === "task.edited" && a.meta.changes?.some((c) => c.field === "status"));
  const shown = list.filter((a) => !(a.action === "task.status" && edits.some((e) => Math.abs(Date.parse(e.createdAt) - Date.parse(a.createdAt)) < 10_000)));
  const lines = shown.flatMap((a) => {
    if (a.action === "task.edited" && a.meta.changes?.length) return a.meta.changes.map((c, i) => ({ key: `${a.id}-${i}`, a, text: c.field === "title" ? <>renamed this to <b className="font-medium">{String(c.to)}</b></> : c.field === "description" ? <>edited the description</> : <>changed <b className="font-medium">{c.field}</b> from <span className="text-muted-foreground">{describeValue(c.field, c.from, db)}</span> to <span>{describeValue(c.field, c.to, db)}</span></> }));
    if (a.action === "task.status") return [{ key: a.id, a, text: <>set status to <b className="font-medium">{db.statuses.find((s) => s.id === a.meta.status)?.name ?? a.meta.status?.toLowerCase()}</b>{a.meta.via && a.meta.via !== "web" ? ` from ${a.meta.via}` : ""}</> }];
    if (a.action === "task.edited") return [{ key: a.id, a, text: <>edited {a.meta.fields?.join(", ")}</> }];
    return [{ key: a.id, a, text: <>{ACTION[a.action] ?? a.action.replace(/^task\./, "").replace(/_/g, " ")}</> }];
  });
  return (
    <ol className="space-y-2.5">
      {lines.map(({ key, a, text }) => <li key={key} className="flex gap-2.5 text-sm"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white/30" /><span className="min-w-0 flex-1 leading-6"><b className="font-medium">{a.actor}</b> {text} <span className="text-xs text-muted-foreground">· {ago(a.createdAt)}</span></span></li>)}
      <li className="flex gap-2.5 text-sm"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white/30" /><span className="text-muted-foreground">Created {fmtDate(row.createdAt, true, db.ctx.tz)}{row.createdById ? ` by ${db.members.find((m) => m.id === row.createdById)?.name ?? "someone"}` : row.meetingTitle ? " from a meeting" : ""}</span></li>
    </ol>
  );
}

/* ---------- body ---------- */
function Body({ row }: { row: Row }) {
  const db = useDb();
  const [initial, setInitial] = useState<Block[] | null>(null);
  const [state, setState] = useState("Saved");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef<Block[] | null>(null);
  useEffect(() => {
    let on = true; setInitial(null);
    api<{ body: Block[] | null }>(`/api/tasks/${row.id}`, "GET").then((r) => on && setInitial(r.body?.length ? r.body : [EMPTY_PAGE_BLOCK()])).catch(() => on && setInitial([EMPTY_PAGE_BLOCK()]));
    return () => { on = false; };
  }, [row.id]);
  const flush = useCallback(() => { clearTimeout(timer.current); if (latest.current) { db.update(row.id, { body: latest.current }, { quiet: true }); latest.current = null; setState("Saved"); } }, [db, row.id]);
  useEffect(() => () => flush(), [flush]);
  if (!initial) return <div className="h-24 animate-pulse rounded-lg bg-white/[0.03]" />;
  return (
    <div className="relative">
      <BlockEditor key={row.id} initial={initial} readOnly={!db.canEdit} saveState={state}
        onChange={(b) => { latest.current = b; setState("Editing…"); clearTimeout(timer.current); timer.current = setTimeout(flush, 1000); }} />
    </div>
  );
}

/* ---------- the page ---------- */
export function TaskPage({ id, mode, onMode, siblings }: { id: string; mode: OpenMode; onMode: (m: OpenMode) => void; siblings: string[] }) {
  const db = useDb();
  const row = db.rows.find((r) => r.id === id);
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const bodyRef = useRef<HTMLDivElement>(null);
  const parent = row?.parentId ? db.rows.find((r) => r.id === row.parentId) : undefined;
  const idx = siblings.indexOf(id);
  const close = useCallback(() => db.open(null), [db]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if (e.key === "Escape" && !typing) close();
      if (!typing && (e.key === "j" || e.key === "k") && idx !== -1) { const n = siblings[idx + (e.key === "j" ? 1 : -1)]; if (n) db.open(n, mode); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close, idx, siblings, db, mode]);

  const link = typeof window !== "undefined" ? `${location.origin}/tasks/${id}` : `/tasks/${id}`;
  const tpl = useMemo(() => row && ({ title: row.title, priority: row.priority, statusKey: effectiveStatus(row, db.statuses).id, tags: row.tags, props: row.props, checklist: row.checklist, project: row.project, recurrence: row.recurrence }), [row, db.statuses]);

  if (!row) return (
    <div className="p-8 text-center text-sm text-muted-foreground">This task was deleted or isn't in this workspace. <button type="button" className="underline" onClick={close}>Back to tasks</button></div>
  );

  const header = (
    <div className="flex items-center gap-1 border-b border-white/[0.06] px-3 py-2 text-sm">
      <button type="button" onClick={close} aria-label="Close" className="rounded-md p-1.5 text-muted-foreground hover:bg-white/[0.06] hover:text-foreground">{mode === "peek" ? <ChevronRight className="h-4 w-4" /> : <X className="h-4 w-4" />}</button>
      <button type="button" onClick={() => onMode(mode === "peek" ? "full" : "peek")} aria-label={mode === "peek" ? "Open as full page" : "Open as side peek"} title={mode === "peek" ? "Open as full page" : "Open as side peek"} className="rounded-md p-1.5 text-muted-foreground hover:bg-white/[0.06] hover:text-foreground">{mode === "peek" ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}</button>
      {siblings.length > 1 && idx !== -1 && <>
        <button type="button" disabled={idx <= 0} onClick={() => db.open(siblings[idx - 1], mode)} aria-label="Previous task (k)" title="Previous (k)" className="rounded-md p-1.5 text-muted-foreground hover:bg-white/[0.06] disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
        <button type="button" disabled={idx >= siblings.length - 1} onClick={() => db.open(siblings[idx + 1], mode)} aria-label="Next task (j)" title="Next (j)" className="rounded-md p-1.5 text-muted-foreground hover:bg-white/[0.06] disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
      </>}
      <nav aria-label="Breadcrumb" className="ml-1 flex min-w-0 items-center gap-1 truncate text-muted-foreground">
        <button type="button" onClick={close} className="hover:text-foreground">Tasks</button>
        {parent && <><ChevronRight className="h-3 w-3 shrink-0" /><button type="button" onClick={() => db.open(parent.id, mode)} className="truncate hover:text-foreground">{parent.title}</button></>}
      </nav>
      <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">Edited {ago(row.updatedAt)}</span>
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast("Copy was blocked", "error"); } }} aria-label="Copy link" title="Copy link" className="rounded-md p-1.5 text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"><Link2 className="h-4 w-4" /></button>
      <PopButton width={240} align="end" title="More" className="rounded-md p-1.5 text-muted-foreground hover:bg-white/[0.06] hover:text-foreground" label={<MoreHorizontal className="h-4 w-4" />}>
        {(c) => (
          <div>
            <MenuItem icon={ExternalLink} onClick={() => { window.open(`/tasks/${id}`, "_blank"); c(); }}>Open in new tab</MenuItem>
            {db.canEdit && <MenuItem icon={Copy} onClick={() => { db.duplicate([id]); c(); }}>Duplicate</MenuItem>}
            {db.canEdit && <MenuItem icon={FileText} onClick={async () => { const name = prompt("Template name", row.title); if (name?.trim() && tpl) { const b = await api<{ body: Block[] | null }>(`/api/tasks/${id}`, "GET").catch(() => ({ body: null })); await db.saveTemplate(name.trim(), { ...tpl, ...(b.body?.length ? { body: b.body } : {}) }); } c(); }}>Save as template</MenuItem>}
            {db.canEdit && parent && <MenuItem onClick={() => { db.update(id, { parentId: null }); c(); }}>Make top-level task</MenuItem>}
            {db.canEdit && <><MenuSep /><MenuItem icon={Trash2} danger onClick={() => { c(); db.remove([id]); close(); }}>Delete</MenuItem></>}
          </div>
        )}
      </PopButton>
    </div>
  );

  const content = (
    <div className={cn("mx-auto w-full px-5 pb-24 sm:px-12", mode === "full" ? "max-w-[860px] pt-10" : "max-w-[760px] pt-8")}>
      <Title row={row} onEnter={() => bodyRef.current?.querySelector<HTMLElement>("[contenteditable=true]")?.focus()} />
      <div className="mt-4"><Properties row={row} /></div>
      {(row.meetingId || row.sourceQuote || row.link) && (
        <div className="mt-4 space-y-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-sm">
          {row.meetingId && <p className="text-muted-foreground">From meeting <Link href={`/meetings/${row.meetingId}`} className="text-foreground underline-offset-4 hover:underline">{row.meetingTitle ?? "meeting"}</Link></p>}
          {row.sourceQuote && <p className="flex gap-2 italic text-muted-foreground"><Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" />{row.sourceQuote}</p>}
          {row.link && <p className="text-muted-foreground">Synced to <a href={row.link.url ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 capitalize text-foreground hover:underline">{row.link.provider}<ExternalLink className="h-3 w-3" /></a></p>}
        </div>
      )}
      <div className="my-6 h-px bg-white/[0.07]" />
      <div ref={bodyRef}><Body row={row} /></div>
      <div className="mt-8 grid gap-8">
        <SubTasks row={row} />
        <Checklist row={row} />
      </div>
      <div className="mt-10 border-t border-white/[0.07] pt-5">
        <div role="tablist" className="mb-4 flex gap-1">
          {(["comments", "activity"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)} className={cn("rounded-md px-2.5 py-1 text-sm capitalize", tab === t ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:text-foreground")}>{t}{t === "comments" && row.comments > 0 ? ` · ${row.comments}` : ""}</button>)}
        </div>
        {tab === "comments" ? <Comments row={row} /> : <ActivityList row={row} />}
      </div>
    </div>
  );

  if (mode === "full") return <div className="-mx-4 -mt-2 rounded-2xl border border-white/[0.07] bg-card/40 sm:mx-0">{header}{content}</div>;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={row.title || "Task"}>
      <div className="absolute inset-0 bg-black/40" onClick={close} />
      <aside className="relative flex h-full w-full flex-col overflow-hidden border-l border-white/10 bg-background shadow-2xl sm:w-[min(760px,94vw)]">
        {header}
        <div className="flex-1 overflow-y-auto">{content}</div>
      </aside>
    </div>
  );
}

