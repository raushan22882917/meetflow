"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, EyeOff, GripVertical, Layers, ListChecks, ListFilter, MessageSquare, Pencil, Plus, Trash2 } from "lucide-react";
import {
  between, CONDS, getValue, groupable, kindOf, moveToGroupPatch, NONE, orderedProps, randomId, sortRows,
  type Group, type PropDef, type Row, type View, type ViewConfig,
} from "@/lib/task-db";
import { cn } from "@/lib/utils";
import { Cell, OpenButton, Value } from "./cells";
import { Chip, MenuItem, MenuSep, Popover, PropIcon } from "./ui";
import { useDb, type DbApi } from "./store";
import { NewProperty } from "./toolbar";
import { useDnd, type DropTarget } from "./drag";

export type Selection = { ids: Set<string>; toggle: (id: string, range?: boolean, list?: string[]) => void; set: (ids: string[]) => void };
export type ViewProps = { view: View; rows: Row[]; groups: Group[]; groupProp?: PropDef; setCfg: (c: Partial<ViewConfig>) => void; sel: Selection };

/* ---------- shared helpers ---------- */

/** The fields a new task gets when added inside a group (e.g. the Done column). */
export function groupInit(g: Group | undefined, groupProp: PropDef | undefined, db: DbApi): Record<string, unknown> {
  if (!g || !groupProp || g.key === NONE || groupProp.readonly) return {};
  switch (groupProp.id) {
    case "status": return { statusKey: g.key };
    case "assignees": return { assigneeIds: [g.key] };
    case "priority": return { priority: g.key };
    case "tags": return { tags: [g.key] };
    case "project": return { project: g.key };
    case "meeting": return { meetingId: g.key };
    case "recurrence": return { recurrence: g.key };
  }
  if (!groupProp.builtin) {
    const id = groupProp.id.replace(/^c:/, "");
    const v = groupProp.type === "checkbox" ? g.value : groupProp.type === "multi_select" || groupProp.type === "person" ? [g.key] : g.key;
    return { props: { [id]: v } };
  }
  void db;
  return {};
}

/** Initial values that make a new task match the view's simple "is"/"contains" filters, so it doesn't vanish on creation. */
export function filterInit(cfg: ViewConfig, props: PropDef[], me: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (cfg.filter.op !== "and") return out;
  for (const r of cfg.filter.rules) {
    if (r.kind !== "rule" || (r.cond !== "is" && r.cond !== "contains")) continue;
    const p = props.find((x) => x.id === r.prop);
    if (!p || p.readonly) continue;
    const vals = (Array.isArray(r.value) ? r.value : r.value != null ? [r.value] : []).map((v) => (v === "__me__" ? me : v));
    if (!vals.length || kindOf(p) === "date" || kindOf(p) === "text" || kindOf(p) === "number") continue;
    const g: Group = { key: String(vals[0]), label: "", color: "gray", rows: [], value: vals[0] };
    Object.assign(out, groupInit(g, p, null as unknown as DbApi));
  }
  return out;
}

function useMover(groupProp: PropDef | undefined, sorted: boolean) {
  const db = useDb();
  return (dragId: string, fromKey: string, to: Group, beforeId: string | null) => {
    const r = db.rows.find((x) => x.id === dragId);
    if (!r) return;
    const patch: Record<string, unknown> = {};
    if (groupProp && fromKey !== to.key) {
      const mp = moveToGroupPatch(r, groupProp, fromKey, to, db.ctx);
      if (!mp) return;
      Object.assign(patch, mp);
    }
    if (!sorted) {
      const list = to.rows.filter((x) => x.id !== dragId);
      const idx = beforeId ? Math.max(0, list.findIndex((x) => x.id === beforeId)) : list.length;
      const prev = list[idx - 1]?.sortOrder, next = list[idx]?.sortOrder;
      if (prev !== undefined && next !== undefined && prev >= next) {
        // Equal positions (old tasks all start at 0): renumber the whole group.
        const ordered = [...list.slice(0, idx), r, ...list.slice(idx)];
        db.setOrders(ordered.map((x, i) => ({ id: x.id, sortOrder: i })));
        if (Object.keys(patch).length) db.update(dragId, patch);
        return;
      }
      patch.sortOrder = between(prev, next);
    }
    if (Object.keys(patch).length) db.update(dragId, patch);
  };
}

function useDropMove(groups: Group[], groupProp: PropDef | undefined, sorted: boolean, enabled: boolean) {
  const move = useMover(groupProp, sorted);
  return useDnd((id: string, from: string, t: DropTarget) => {
    const g = groups.find((x) => x.key === t.group);
    if (!g || t.before === id) return;
    if (sorted && g.key === from) return;
    move(id, from, g, t.before ?? null);
  }, enabled);
}

function QuickAdd({ init, className, label = "New", onDone, autoFocus }: { init: Record<string, unknown>; className?: string; label?: string; onDone?: () => void; autoFocus?: boolean }) {
  const db = useDb();
  const [open, setOpen] = useState(!!autoFocus);
  const [text, setText] = useState("");
  if (!db.canEdit) return null;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={cn("flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-white/[0.04] hover:text-foreground", className)}><Plus className="h-4 w-4" />{label}</button>;
  const submit = async () => {
    const title = text.trim();
    if (!title) { setOpen(false); onDone?.(); return; }
    setText("");
    await db.create({ ...init, title });
  };
  return (
    <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a name, press Enter" aria-label="New task name"
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } if (e.key === "Escape") { setText(""); setOpen(false); onDone?.(); } }}
      onBlur={() => { if (text.trim()) submit(); setOpen(false); onDone?.(); }}
      className={cn("h-9 w-full rounded-md border border-brand/40 bg-background px-2 text-sm outline-none", className)} />
  );
}

function GroupHeader({ g, collapsed, onToggle, groupProp, children }: { g: Group; collapsed: boolean; onToggle: () => void; groupProp?: PropDef; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-2">
      <button type="button" onClick={onToggle} aria-expanded={!collapsed} className="flex items-center gap-1.5 rounded-md px-1 py-0.5 hover:bg-white/[0.05]">
        {collapsed ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        {groupProp?.type === "person" && g.key !== NONE ? <span className="text-sm font-medium">{g.label}</span> : <Chip color={g.color} dot={groupProp?.type === "status"}>{g.label}</Chip>}
      </button>
      <span className="text-xs text-muted-foreground">{g.rows.length}</span>
      {children}
    </div>
  );
}

function useCollapse(cfg: ViewConfig, setCfg: (c: Partial<ViewConfig>) => void) {
  return { isCollapsed: (k: string) => cfg.collapsed.includes(k), toggle: (k: string) => setCfg({ collapsed: cfg.collapsed.includes(k) ? cfg.collapsed.filter((x) => x !== k) : [...cfg.collapsed, k] }) };
}

function Meta({ r }: { r: Row }) {
  const db = useDb();
  const subs = db.rows.filter((x) => x.parentId === r.id);
  const done = r.checklist.filter((c) => c.done).length;
  return (
    <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
      {subs.length > 0 && <span className="flex items-center gap-0.5" title="Sub-tasks"><Layers className="h-3 w-3" />{subs.length}</span>}
      {r.checklist.length > 0 && <span className="flex items-center gap-0.5" title="Checklist"><ListChecks className="h-3 w-3" />{done}/{r.checklist.length}</span>}
      {r.comments > 0 && <span className="flex items-center gap-0.5" title="Comments"><MessageSquare className="h-3 w-3" />{r.comments}</span>}
    </span>
  );
}

/* ---------- table ---------- */
const DEFAULT_W: Partial<Record<PropDef["type"], number>> = { title: 300, status: 150, person: 170, date: 150, checkbox: 90, number: 110, created_time: 170, updated_time: 170, multi_select: 200, text: 220 };

function HeaderMenu({ prop, cfg, setCfg, close }: { prop: PropDef; cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void; close: () => void }) {
  const db = useDb();
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(prop.name);
  const sortBy = (dir: "asc" | "desc") => { setCfg({ sorts: [{ prop: prop.id, dir }, ...cfg.sorts.filter((s) => s.prop !== prop.id)] }); close(); };
  const id = prop.id.replace(/^c:/, "");
  return (
    <div>
      {!prop.builtin && db.canEdit && (edit
        ? <div className="p-1"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { db.editProperty(id, { name: name.trim() }); close(); } }} className="h-8 w-full rounded-md border border-white/10 bg-background px-2 text-sm outline-none" aria-label="Property name" /></div>
        : <MenuItem icon={Pencil} onClick={() => setEdit(true)}>Rename</MenuItem>)}
      <MenuItem icon={ArrowUp} onClick={() => sortBy("asc")}>Sort ascending</MenuItem>
      <MenuItem icon={ArrowDown} onClick={() => sortBy("desc")}>Sort descending</MenuItem>
      <MenuItem icon={ListFilter} onClick={() => { setCfg({ filter: { ...cfg.filter, rules: [...cfg.filter.rules, { kind: "rule", id: randomId("r"), prop: prop.id, cond: CONDS[kindOf(prop)][0] }] } }); close(); }}>Filter</MenuItem>
      {groupable(prop) && <MenuItem icon={Layers} onClick={() => { setCfg({ groupBy: { prop: prop.id }, collapsed: [] }); close(); }}>Group by {prop.name}</MenuItem>}
      {prop.id !== "title" && <MenuItem icon={EyeOff} onClick={() => { setCfg({ hidden: [...cfg.hidden, prop.id] }); close(); }}>Hide in view</MenuItem>}
      {!prop.builtin && db.canEdit && <><MenuSep /><MenuItem icon={Trash2} danger onClick={() => { if (confirm(`Delete the property “${prop.name}” and its values from every task?`)) { db.deleteProperty(id); close(); } }}>Delete property</MenuItem></>}
    </div>
  );
}

function HeaderCell({ prop, width, cfg, setCfg, onDragStart, onDrop, dragging }: { prop: PropDef; width: number; cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void; onDragStart: () => void; onDrop: () => void; dragging: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, w0 = width;
    const el = ref.current!;
    const move = (ev: PointerEvent) => { el.style.width = `${Math.max(60, w0 + ev.clientX - x0)}px`; };
    const up = (ev: PointerEvent) => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setCfg({ widths: { ...cfg.widths, [prop.id]: Math.max(60, Math.min(1000, w0 + ev.clientX - x0)) } }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  return (
    <div ref={ref} role="columnheader" style={{ width }} draggable={prop.id !== "title"} onDragStart={(e) => { e.dataTransfer.setData("text/col", prop.id); onDragStart(); }} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}
      className={cn("relative flex h-9 shrink-0 items-center border-r border-white/[0.06] text-[13px] text-muted-foreground", dragging && "opacity-40")}>
      <button type="button" onClick={() => setOpen(true)} className="flex h-full min-w-0 flex-1 items-center gap-1.5 px-2 text-left hover:bg-white/[0.04]"><PropIcon type={prop.type} /><span className="truncate">{prop.name}</span></button>
      <span onPointerDown={startResize} className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize hover:bg-brand/40" aria-hidden />
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={230}><HeaderMenu prop={prop} cfg={cfg} setCfg={setCfg} close={() => setOpen(false)} /></Popover>
    </div>
  );
}

export function TableView({ view, groups, groupProp, setCfg, sel }: ViewProps) {
  const db = useDb();
  const cfg = view.config;
  const cols = orderedProps(db.props, cfg).filter((p) => !p.hidden);
  const widthOf = (p: PropDef) => cfg.widths[p.id] ?? DEFAULT_W[p.type] ?? 160;
  const total = 44 + cols.reduce((n, p) => n + widthOf(p), 0) + 44;
  const [dragCol, setDragCol] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [addCol, setAddCol] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const sorted = cfg.sorts.length > 0;
  const grouped = !!groupProp;
  const canDrag = db.canEdit && (!sorted || grouped);
  const { drag, over, bind } = useDropMove(groups, groupProp, sorted, canDrag);
  const { isCollapsed, toggle } = useCollapse(cfg, setCfg);
  const children = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of db.rows) if (r.parentId) m.set(r.parentId, [...(m.get(r.parentId) ?? []), r]);
    return m;
  }, [db.rows]);

  const dropCol = (target: string) => {
    if (!dragCol || dragCol === target || target === "title") return setDragCol(null);
    const ids = orderedProps(db.props, cfg).map((p) => p.id);
    ids.splice(ids.indexOf(target), 0, ids.splice(ids.indexOf(dragCol), 1)[0]);
    setCfg({ order: ids });
    setDragCol(null);
  };

  // Flattened rows for keyboard navigation
  let ri = 0;
  const allVisible: string[] = [];
  const nav = (e: React.KeyboardEvent) => {
    const at = (e.currentTarget as HTMLElement).dataset.cell?.split(":").map(Number);
    if (!at) return;
    let [r, c] = at;
    if (e.key === "ArrowDown") r++; else if (e.key === "ArrowUp") r--; else if (e.key === "ArrowRight" || (e.key === "Tab" && !e.shiftKey)) c++; else if (e.key === "ArrowLeft" || (e.key === "Tab" && e.shiftKey)) c--;
    else if (e.key === "Escape") { sel.set([]); return; }
    else if (e.key === " " && !e.shiftKey) { e.preventDefault(); const id = allVisible[r]; if (id) sel.toggle(id); return; }
    else return;
    const el = box.current?.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`);
    if (el) { e.preventDefault(); el.focus(); }
  };

  const renderRow = (r: Row, g: Group, depth: number): React.ReactNode => {
    const idx = ri++;
    allVisible.push(r.id);
    const kids = children.get(r.id) ?? [];
    const open = expanded.has(r.id);
    const checked = sel.ids.has(r.id);
    return (
      <div key={`${g.key}-${r.id}-${depth}`}>
        <div role="row" aria-selected={checked} data-drop={depth === 0 ? "" : undefined} data-drop-group={g.key} data-drop-before={r.id}
          className={cn("group/row flex border-b border-white/[0.06] transition-colors hover:bg-white/[0.025]", checked && "bg-sky-400/[0.07] hover:bg-sky-400/10", drag && over?.group === g.key && over.before === r.id && drag.id !== r.id && "shadow-[inset_0_2px_0_0_hsl(var(--brand)/0.8)]", drag?.id === r.id && "opacity-40")}>
          <div className="flex w-11 shrink-0 items-center justify-end gap-0.5 pr-1">
            {db.canEdit && depth === 0 && <span {...bind(r.id, g.key, (el) => el.closest("[role=row]") as HTMLElement)}
              title={canDrag ? "Drag to move" : "Remove sorts to reorder by hand"} className={cn("touch-none rounded p-0.5 text-muted-foreground/60 opacity-0 group-hover/row:opacity-100", canDrag ? "cursor-grab hover:bg-white/10" : "cursor-not-allowed")}><GripVertical className="h-3.5 w-3.5" /></span>}
            <input type="checkbox" checked={checked} onChange={() => undefined} onClick={(e) => sel.toggle(r.id, e.shiftKey, allVisible)} aria-label={`Select ${r.title}`}
              className={cn("h-3.5 w-3.5 cursor-pointer accent-sky-400", !checked && !sel.ids.size && "opacity-0 group-hover/row:opacity-100")} />
          </div>
          {cols.map((p, ci) => (
            <div key={p.id} role="gridcell" style={{ width: widthOf(p) }} className={cn("relative shrink-0 border-r border-white/[0.06] px-2 py-1", cfg.wrap ? "" : "h-[37px] overflow-hidden")}>
              {p.id === "title" ? (
                <div className="flex h-full min-w-0 items-center gap-1" style={{ paddingLeft: depth * 18 }}>
                  {kids.length > 0 ? <button type="button" aria-label={open ? "Collapse sub-tasks" : "Expand sub-tasks"} onClick={() => setExpanded((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} className="rounded p-0.5 text-muted-foreground hover:bg-white/10">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</button> : depth > 0 ? <span className="w-4" /> : null}
                  <Cell row={r} prop={p} cellId={`${idx}:${ci}`} onNav={nav} wrap={cfg.wrap} className="min-w-0 flex-1" />
                  <Meta r={r} />
                  <OpenButton id={r.id} className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 group-hover/row:opacity-100 focus:opacity-100" />
                </div>
              ) : <Cell row={r} prop={p} cellId={`${idx}:${ci}`} onNav={nav} wrap={cfg.wrap} className="h-full" />}
            </div>
          ))}
        </div>
        {open && sortRows(kids, [], db.props, db.ctx).map((k) => renderRow(k, g, depth + 1))}
      </div>
    );
  };

  return (
    <div ref={box} data-hscroll="" className="-mx-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" role="grid" aria-label={view.name} aria-rowcount={groups.reduce((n, g) => n + g.rows.length, 0)}>
      <div style={{ minWidth: total }}>
        <div role="row" className="sticky top-0 z-10 flex border-y border-white/[0.06] bg-background">
          <div className="flex w-11 shrink-0 items-center justify-end pr-1">
            <input type="checkbox" aria-label="Select all" checked={!!sel.ids.size && groups.every((g) => g.rows.every((r) => sel.ids.has(r.id)))} onChange={(e) => sel.set(e.target.checked ? groups.flatMap((g) => g.rows.map((r) => r.id)) : [])} className={cn("h-3.5 w-3.5 cursor-pointer accent-sky-400", !sel.ids.size && "opacity-40 hover:opacity-100")} />
          </div>
          {cols.map((p) => <HeaderCell key={p.id} prop={p} width={widthOf(p)} cfg={cfg} setCfg={setCfg} dragging={dragCol === p.id} onDragStart={() => setDragCol(p.id)} onDrop={() => dropCol(p.id)} />)}
          {db.canEdit && <button ref={addRef} type="button" onClick={() => setAddCol(true)} aria-label="Add a property" className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"><Plus className="h-4 w-4" /></button>}
          <Popover anchor={addRef} open={addCol} onClose={() => setAddCol(false)} width={280} align="end"><NewProperty onDone={() => setAddCol(false)} /></Popover>
        </div>
        {groups.map((g) => {
          const collapsed = grouped && isCollapsed(g.key);
          return (
            <section key={g.key} aria-label={g.label || "Tasks"} data-drop="" data-drop-group={g.key} className={cn(drag && over?.group === g.key && !over.before && "bg-white/[0.02]")}>
              {grouped && <div className="sticky left-0 w-fit"><GroupHeader g={g} groupProp={groupProp} collapsed={collapsed} onToggle={() => toggle(g.key)} /></div>}
              {!collapsed && <>
                {g.rows.map((r) => renderRow(r, g, 0))}
                <div className="sticky left-0 w-[min(100%,360px)] border-b border-white/[0.06] py-0.5 pl-9"><QuickAdd init={{ ...filterInit(cfg, db.props, db.ctx.me), ...groupInit(g, groupProp, db), sortOrder: (g.rows[g.rows.length - 1]?.sortOrder ?? 0) + 1 }} /></div>
                <div className="sticky left-0 px-11 py-1.5 text-[11px] text-muted-foreground">Count <span className="text-foreground/80">{g.rows.length}</span></div>
              </>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- cards (board + gallery) ---------- */
/** Page body (markdown) as plain preview text for gallery cards. */
export const mdPreview = (md: string) => md
  .replace(/^\s*[-*] \[x\] /gim, "☑ ").replace(/^\s*[-*] \[ \] /gim, "☐ ").replace(/^#{1,3} /gm, "").replace(/^\s*[-*] /gm, "• ").replace(/^> ?/gm, "")
  .replace(/\*\*|~~|`/g, "").replace(/\\([\\`*_{}\[\]()#+\-.!~>])/g, "$1");
function Card({ r, cardProps, size, isOver, preview, dragProps }: {
  r: Row; cardProps: PropDef[]; size: ViewConfig["cardSize"]; isOver?: boolean; preview?: boolean; dragProps?: Record<string, unknown>;
}) {
  const db = useDb();
  const shown = cardProps.filter((p) => { const v = getValue(r, p, db.ctx); return p.type === "checkbox" || !(v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)); });
  const titleProp = db.props.find((p) => p.id === "title")!;
  const done = r.checklist.filter((c) => c.done).length;
  return (
    <div {...dragProps}
      onClick={() => db.open(r.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") db.open(r.id); }}
      className={cn("group/card relative cursor-pointer rounded-xl border border-white/[0.08] bg-card text-sm shadow-soft outline-none transition-colors hover:border-white/20 focus-visible:ring-2 focus-visible:ring-brand/60", isOver && "shadow-[0_-3px_0_0_hsl(var(--brand)/0.7)]")}>
      {preview && (
        <div className={cn("overflow-hidden border-b border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-xs leading-5 text-muted-foreground", size === "small" ? "h-16" : size === "large" ? "h-40" : "h-28")}>
          {r.description ? <p className="line-clamp-6 whitespace-pre-line">{mdPreview(r.description)}</p> : r.checklist.length ? r.checklist.slice(0, 5).map((c) => <p key={c.id} className={cn("truncate", c.done && "line-through")}>{c.done ? "☑" : "☐"} {c.text}</p>) : r.sourceQuote ? <p className="line-clamp-5 italic">“{r.sourceQuote}”</p> : <span className="opacity-50">No content</span>}
        </div>
      )}
      <div className={cn("space-y-1.5", size === "small" ? "p-2" : "p-3")}>
        <div className="flex items-start gap-2"><Value row={r} prop={titleProp} /><span className="ml-auto pt-0.5"><Meta r={r} /></span></div>
        {r.meetingTitle && size !== "small" && !cardProps.some((p) => p.id === "meeting") && <p className="truncate text-xs text-muted-foreground">From {r.meetingTitle}</p>}
        {shown.length > 0 && <div data-nodrag="" className={cn("flex flex-wrap items-center gap-1.5", size === "large" && "flex-col items-start")} onClick={(e) => e.stopPropagation()}>{shown.map((p) => <Cell key={p.id} row={r} prop={p} className="min-h-0 max-w-full" />)}</div>}
        {r.checklist.length > 0 && <div className="h-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-emerald-400/70" style={{ width: `${(done / r.checklist.length) * 100}%` }} /></div>}
      </div>
    </div>
  );
}

export function BoardView({ view, groups, groupProp, setCfg }: ViewProps) {
  const db = useDb();
  const cfg = view.config;
  const cardProps = orderedProps(db.props, cfg).filter((p) => !p.hidden && p.id !== "title" && p.id !== cfg.groupBy?.prop);
  const sorted = cfg.sorts.length > 0;
  const { drag, over, bind } = useDropMove(groups, groupProp, sorted, db.canEdit);
  const { isCollapsed, toggle } = useCollapse(cfg, setCfg);
  const visible = groups.filter((g) => !isCollapsed(g.key));
  const hidden = groups.filter((g) => isCollapsed(g.key));
  const colW = cfg.cardSize === "small" ? "w-[240px]" : cfg.cardSize === "large" ? "w-[340px]" : "w-[280px]";
  return (
    <div data-hscroll="" className={cn("-mx-4 flex gap-3 overflow-x-auto px-4 pb-6 sm:mx-0 sm:px-0", !drag && "snap-x")}>
      {visible.map((g) => (
        <section key={g.key} aria-label={g.label} data-drop="" data-drop-group={g.key} className={cn("flex shrink-0 snap-start flex-col rounded-2xl p-1.5 transition-colors", colW, drag && over?.group === g.key && "bg-white/[0.04]")}>
          <div className="group/h flex items-center gap-2 px-1 pb-2 pt-0.5">
            {groupProp?.type === "person" && g.key !== NONE ? <span className="text-sm font-medium">{g.label}</span> : <Chip color={g.color} dot={groupProp?.type === "status"}>{g.label}</Chip>}
            <span className="text-xs text-muted-foreground">{g.rows.length}</span>
            <button type="button" onClick={() => toggle(g.key)} aria-label={`Hide ${g.label}`} title="Collapse group" className="ml-auto rounded p-1 text-muted-foreground opacity-0 hover:bg-white/10 group-hover/h:opacity-100 focus:opacity-100"><ChevronRight className="h-3.5 w-3.5 rotate-180" /></button>
          </div>
          <div className="flex flex-col gap-2">
            {g.rows.map((r) => (
              <div key={r.id} data-drop="" data-drop-group={g.key} data-drop-before={r.id} className={cn("touch-manipulation", drag?.id === r.id && "opacity-40")}>
                <Card r={r} cardProps={cardProps} size={cfg.cardSize} isOver={!!drag && over?.group === g.key && over.before === r.id && drag.id !== r.id} dragProps={bind(r.id, g.key)} />
              </div>
            ))}
            <QuickAdd init={{ ...filterInit(cfg, db.props, db.ctx.me), ...groupInit(g, groupProp, db), sortOrder: (g.rows[g.rows.length - 1]?.sortOrder ?? 0) + 1 }} />
          </div>
        </section>
      ))}
      {hidden.length > 0 && (
        <section aria-label="Hidden groups" className="w-[220px] shrink-0 p-1.5">
          <p className="px-1 pb-2 text-sm text-muted-foreground">Hidden groups</p>
          {hidden.map((g) => (
            <button key={g.key} type="button" onClick={() => toggle(g.key)} data-drop="" data-drop-group={g.key}
              aria-label={`Show ${g.label}`} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.04]", drag && over?.group === g.key && "bg-white/[0.06]")}><Chip color={g.color} dot={groupProp?.type === "status"}>{g.label}</Chip><span className="ml-auto text-xs text-muted-foreground">{g.rows.length}</span></button>
          ))}
        </section>
      )}
    </div>
  );
}

export function GalleryView({ view, groups, groupProp, setCfg }: ViewProps) {
  const db = useDb();
  const cfg = view.config;
  const cardProps = orderedProps(db.props, cfg).filter((p) => !p.hidden && p.id !== "title");
  const { isCollapsed, toggle } = useCollapse(cfg, setCfg);
  const grid = cfg.cardSize === "small" ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : cfg.cardSize === "large" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
  return (
    <div className="pb-6">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label || "Tasks"} className="mb-4">
          {groupProp && <GroupHeader g={g} groupProp={groupProp} collapsed={isCollapsed(g.key)} onToggle={() => toggle(g.key)} />}
          {!(groupProp && isCollapsed(g.key)) && (
            <div className={cn("grid gap-3", grid)}>
              {g.rows.map((r) => <Card key={r.id} r={r} cardProps={cardProps} size={cfg.cardSize} preview />)}
              {db.canEdit && <div className="flex min-h-[120px] items-center rounded-xl border border-dashed border-white/10"><QuickAdd init={{ ...filterInit(cfg, db.props, db.ctx.me), ...groupInit(g, groupProp, db) }} className="justify-center" /></div>}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/* ---------- list ---------- */
export function ListView({ view, groups, groupProp, setCfg, sel }: ViewProps) {
  const db = useDb();
  const cfg = view.config;
  const shownProps = orderedProps(db.props, cfg).filter((p) => !p.hidden && p.id !== "title" && p.id !== cfg.groupBy?.prop);
  const titleProp = db.props.find((p) => p.id === "title")!;
  const statusProp = db.props.find((p) => p.id === "status")!;
  const sorted = cfg.sorts.length > 0;
  const { drag, over, bind } = useDropMove(groups, groupProp, sorted, db.canEdit && (!sorted || !!groupProp));
  const { isCollapsed, toggle } = useCollapse(cfg, setCfg);
  const all = groups.flatMap((g) => g.rows.map((r) => r.id));
  return (
    <div className="pb-6">
      {groups.map((g) => {
        const collapsed = !!groupProp && isCollapsed(g.key);
        return (
          <section key={g.key} aria-label={g.label || "Tasks"} className="mb-2" data-drop="" data-drop-group={g.key}>
            {groupProp && <GroupHeader g={g} groupProp={groupProp} collapsed={collapsed} onToggle={() => toggle(g.key)} />}
            {!collapsed && (
              <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-card/40">
                {g.rows.map((r) => {
                  const isDone = statusProp && db.statuses.find((s) => s.id === getValue(r, statusProp, db.ctx))?.group === "DONE";
                  const checked = sel.ids.has(r.id);
                  return (
                    <div key={r.id} {...bind(r.id, g.key)} data-drop="" data-drop-group={g.key} data-drop-before={r.id}
                      onClick={() => db.open(r.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) db.open(r.id); }}
                      className={cn("group/row flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 outline-none transition-colors hover:bg-white/[0.03] focus-visible:bg-white/[0.04]", checked && "bg-sky-400/[0.07]", drag && over?.group === g.key && over.before === r.id && drag.id !== r.id && "shadow-[inset_0_2px_0_0_hsl(var(--brand)/0.8)]", drag?.id === r.id && "opacity-40")}>
                      <input type="checkbox" checked={checked} onChange={() => undefined} onClick={(e) => { e.stopPropagation(); sel.toggle(r.id, e.shiftKey, all); }} aria-label={`Select ${r.title}`} className={cn("h-3.5 w-3.5 accent-sky-400", !checked && !sel.ids.size && "sm:opacity-0 sm:group-hover/row:opacity-100")} />
                      <button type="button" data-nodrag="" aria-label={isDone ? "Mark not done" : "Mark done"} disabled={!db.canEdit} onClick={(e) => { e.stopPropagation(); const target = db.statuses.find((s) => s.group === (isDone ? "TODO" : "DONE")); if (target) db.update(r.id, { statusKey: target.id }); }}
                        className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition-colors", isDone ? "border-emerald-400 bg-emerald-400/80 text-black" : "border-white/30 hover:border-white/60")}>{isDone && <svg viewBox="0 0 12 12" className="h-2.5 w-2.5"><path d="M2.5 6.2l2.2 2.2 4.8-4.8" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>}</button>
                      <span className={cn("min-w-0 flex-1 truncate", isDone && "text-muted-foreground line-through")}><Value row={r} prop={titleProp} /></span>
                      <Meta r={r} />
                      <span data-nodrag="" className="flex w-full flex-wrap items-center gap-1.5 pl-[52px] sm:w-auto sm:pl-0" onClick={(e) => e.stopPropagation()}>
                        {shownProps.map((p) => { const v = getValue(r, p, db.ctx); if (p.type !== "checkbox" && (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length))) return null; return <Cell key={p.id} row={r} prop={p} className="min-h-0" />; })}
                      </span>
                    </div>
                  );
                })}
                <div className="px-1 py-0.5"><QuickAdd init={{ ...filterInit(cfg, db.props, db.ctx.me), ...groupInit(g, groupProp, db), sortOrder: (g.rows[g.rows.length - 1]?.sortOrder ?? 0) + 1 }} /></div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
