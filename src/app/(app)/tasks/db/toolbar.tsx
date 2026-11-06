"use client";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, Copy, Download, Eye, EyeOff, GripVertical, Layers, ListFilter, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import {
  COND_LABEL, CONDS, countRules, groupable, kindOf, needsValue, orderedProps, PROP_TYPES, randomId, TYPE_LABEL, WITHIN, WITHIN_LABEL,
  type Cond, type CustomType, type FilterGroup, type Option, type PropDef, type Rule, type Sort, type View, type ViewConfig, type ViewType,
} from "@/lib/task-db";
import { cn } from "@/lib/utils";
import { Chip, fieldCls, MenuItem, MenuLabel, MenuSep, PopButton, Popover, PropIcon, smallBtn } from "./ui";
import { useDb } from "./store";
import { VIEW_ICON, VIEW_LABEL } from "./view-icons";

const selCls = "h-8 rounded-md border border-white/10 bg-background px-1.5 text-sm outline-none focus:border-brand/60";

/** Options a filter value can take (select-like properties). */
function valueOptions(p: PropDef, members: { id: string; name: string }[]): Option[] {
  if (p.type === "person" || p.type === "created_by" || p.type === "updated_by") return [{ id: "__me__", name: "Me", color: "blue" }, ...members.map((m) => ({ id: m.id, name: m.name, color: "gray" as const }))];
  return p.options ?? [];
}

function MultiPick({ options, value, onChange }: { options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  const names = value.map((v) => options.find((o) => o.id === v)?.name).filter(Boolean);
  return (
    <PopButton width={240} className={cn(selCls, "flex min-w-[120px] max-w-[220px] items-center gap-1 text-left")} label={<><span className="truncate">{names.length ? names.join(", ") : <span className="text-muted-foreground">Select…</span>}</span><ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" /></>}>
      {() => (
        <div className="max-h-72 overflow-auto">
          {options.map((o) => (
            <button key={o.id} type="button" onClick={() => onChange(value.includes(o.id) ? value.filter((x) => x !== o.id) : [...value, o.id])} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/[0.06]">
              <span className={cn("grid h-4 w-4 place-items-center rounded border", value.includes(o.id) ? "border-brand bg-brand text-brand-foreground" : "border-white/25")}>{value.includes(o.id) && <Check className="h-3 w-3" />}</span>
              <Chip color={o.color}>{o.name}</Chip>
            </button>
          ))}
          {!options.length && <div className="px-2 py-2 text-xs text-muted-foreground">No options yet</div>}
        </div>
      )}
    </PopButton>
  );
}

function RuleValue({ rule, prop, onChange }: { rule: Rule; prop: PropDef; onChange: (v: unknown) => void }) {
  const db = useDb();
  if (!needsValue(rule.cond)) return null;
  const kind = kindOf(prop);
  if (kind === "select" || kind === "multi") {
    const v = Array.isArray(rule.value) ? (rule.value as string[]) : rule.value ? [String(rule.value)] : [];
    return <MultiPick options={valueOptions(prop, db.members)} value={v} onChange={onChange} />;
  }
  if (kind === "checkbox") return <select className={selCls} value={rule.value === true ? "true" : "false"} onChange={(e) => onChange(e.target.value === "true")} aria-label="Value"><option value="true">Checked</option><option value="false">Unchecked</option></select>;
  if (kind === "date") {
    if (rule.cond === "within") return <select className={selCls} value={String(rule.value ?? "")} onChange={(e) => onChange(e.target.value)} aria-label="Value"><option value="">Choose…</option>{WITHIN.map((w) => <option key={w} value={w}>{WITHIN_LABEL[w]}</option>)}</select>;
    return (
      <span className="flex items-center gap-1">
        <select className={selCls} value={rule.value === "today" ? "today" : "exact"} onChange={(e) => onChange(e.target.value === "today" ? "today" : "")} aria-label="Date kind"><option value="today">Today</option><option value="exact">Exact date</option></select>
        {rule.value !== "today" && <input type="date" className={selCls} value={String(rule.value ?? "")} onChange={(e) => onChange(e.target.value)} aria-label="Date" />}
      </span>
    );
  }
  return <input className={cn(selCls, "w-36 px-2")} type={kind === "number" ? "number" : "text"} value={String(rule.value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder="Value" aria-label="Value" />;
}

function newRule(props: PropDef[], propId?: string): Rule {
  const p = props.find((x) => x.id === propId) ?? props.find((x) => x.id === "status")!;
  return { kind: "rule", id: randomId("r"), prop: p.id, cond: CONDS[kindOf(p)][0], value: undefined };
}

function GroupEditor({ g, onChange, onRemove, depth }: { g: FilterGroup; onChange: (g: FilterGroup) => void; onRemove?: () => void; depth: number }) {
  const db = useDb();
  const props = db.props;
  const set = (i: number, x: Rule | FilterGroup | null) => onChange({ ...g, rules: x ? g.rules.map((r, j) => (j === i ? x : r)) : g.rules.filter((_, j) => j !== i) });
  return (
    <div className={cn("space-y-1.5", depth > 0 && "rounded-lg border border-white/10 bg-white/[0.02] p-2")}>
      {g.rules.map((r, i) => {
        const lead = i === 0 ? <span className="w-14 shrink-0 px-1 text-xs text-muted-foreground">Where</span>
          : i === 1 ? <select className={cn(selCls, "w-14 shrink-0")} value={g.op} onChange={(e) => onChange({ ...g, op: e.target.value as "and" | "or" })} aria-label="Combine with"><option value="and">And</option><option value="or">Or</option></select>
          : <span className="w-14 shrink-0 px-1 text-xs capitalize text-muted-foreground">{g.op}</span>;
        if (r.kind === "group") return <div key={r.id} className="flex items-start gap-1.5">{lead}<div className="min-w-0 flex-1"><GroupEditor g={r} depth={depth + 1} onChange={(x) => set(i, x)} onRemove={() => set(i, null)} /></div></div>;
        const p = props.find((x) => x.id === r.prop) ?? props[0];
        const conds = CONDS[kindOf(p)];
        return (
          <div key={r.id} className="flex flex-wrap items-center gap-1.5">
            {lead}
            <select className={cn(selCls, "max-w-[150px]")} value={r.prop} aria-label="Property" onChange={(e) => { const np = props.find((x) => x.id === e.target.value)!; set(i, { ...r, prop: np.id, cond: CONDS[kindOf(np)][0], value: undefined }); }}>
              {props.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <select className={selCls} value={r.cond} aria-label="Condition" onChange={(e) => set(i, { ...r, cond: e.target.value as Cond, value: e.target.value === "within" ? "next_week" : r.cond === "within" ? undefined : r.value })}>
              {conds.map((c) => <option key={c} value={c}>{COND_LABEL[c]}</option>)}
            </select>
            <RuleValue rule={r} prop={p} onChange={(v) => set(i, { ...r, value: v })} />
            <button type="button" onClick={() => set(i, null)} aria-label="Remove rule" className="ml-auto rounded p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-1 pt-0.5">
        <button type="button" onClick={() => onChange({ ...g, rules: [...g.rules, newRule(props)] })} className={smallBtn}><Plus className="h-3.5 w-3.5" />Add filter rule</button>
        {depth === 0 && <button type="button" onClick={() => onChange({ ...g, rules: [...g.rules, { kind: "group", id: randomId("g"), op: g.op === "and" ? "or" : "and", rules: [newRule(props)] }] })} className={smallBtn}><Layers className="h-3.5 w-3.5" />Add filter group</button>}
        {onRemove && <button type="button" onClick={onRemove} className={cn(smallBtn, "ml-auto")}><Trash2 className="h-3.5 w-3.5" />Remove group</button>}
      </div>
    </div>
  );
}

export function FilterButton({ cfg, setCfg }: { cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void }) {
  const n = countRules(cfg.filter);
  return (
    <PopButton width={620} align="end" active={n > 0} className={cn(smallBtn, n > 0 && "text-sky-300")} title="Filter" label={<><ListFilter className="h-4 w-4" /><span className="hidden sm:inline">Filter</span>{n > 0 && <span className="text-xs">{n}</span>}</>}>
      {() => (
        <div className="p-2">
          {!cfg.filter.rules.length && <p className="px-1 pb-2 text-sm text-muted-foreground">No filters. Add a rule to narrow this view; rules are saved with the view.</p>}
          <GroupEditor g={cfg.filter} depth={0} onChange={(filter) => setCfg({ filter })} />
          {n > 0 && <><MenuSep /><MenuItem icon={X} onClick={() => setCfg({ filter: { ...cfg.filter, rules: [] } })}>Clear all filters</MenuItem></>}
        </div>
      )}
    </PopButton>
  );
}

/** Pills under the toolbar summarising the filter rules; click one to edit. */
export function FilterPills({ cfg, setCfg }: { cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void }) {
  const db = useDb();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  if (!cfg.filter.rules.length && !cfg.sorts.length) return null;
  const describe = (r: Rule | FilterGroup): string => {
    if (r.kind === "group") return `${r.rules.length} rules (${r.op})`;
    const p = db.props.find((x) => x.id === r.prop);
    if (!p) return "…";
    if (!needsValue(r.cond)) return `${p.name} ${COND_LABEL[r.cond]}`;
    const opts = valueOptions(p, db.members);
    const v = Array.isArray(r.value) ? (r.value as string[]).map((x) => opts.find((o) => o.id === x)?.name ?? x).join(", ") : r.cond === "within" ? WITHIN_LABEL[r.value as keyof typeof WITHIN_LABEL] ?? "" : String(r.value ?? "");
    return `${p.name}${r.cond === "is" || r.cond === "contains" ? ":" : ` ${COND_LABEL[r.cond]}`} ${v || "…"}`;
  };
  return (
    <div ref={ref} className="flex flex-wrap items-center gap-1.5 pb-3">
      {cfg.sorts.map((s, i) => { const p = db.props.find((x) => x.id === s.prop); return p ? <span key={`s${i}`} className="inline-flex h-7 items-center gap-1 rounded-full border border-white/10 px-2.5 text-xs text-muted-foreground">{s.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}{p.name}</span> : null; })}
      {cfg.filter.rules.length > 1 && <span className="text-xs text-muted-foreground">match {cfg.filter.op === "and" ? "all" : "any"}:</span>}
      {cfg.filter.rules.map((r) => (
        <button key={r.id} type="button" onClick={() => setOpen(true)} className="inline-flex h-7 max-w-[260px] items-center gap-1 truncate rounded-full border border-sky-400/25 bg-sky-400/10 px-2.5 text-xs text-sky-200 hover:bg-sky-400/15">{describe(r)}</button>
      ))}
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={620}>
        <div className="p-2"><GroupEditor g={cfg.filter} depth={0} onChange={(filter) => setCfg({ filter })} /></div>
      </Popover>
    </div>
  );
}

export function SortButton({ cfg, setCfg }: { cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void }) {
  const db = useDb();
  const sortable = db.props;
  const set = (sorts: Sort[]) => setCfg({ sorts });
  return (
    <PopButton width={380} align="end" active={cfg.sorts.length > 0} className={cn(smallBtn, cfg.sorts.length > 0 && "text-sky-300")} title="Sort" label={<><ArrowUpDown className="h-4 w-4" /><span className="hidden sm:inline">Sort</span>{cfg.sorts.length > 0 && <span className="text-xs">{cfg.sorts.length}</span>}</>}>
      {() => (
        <div className="space-y-1.5 p-2">
          {!cfg.sorts.length && <p className="px-1 text-sm text-muted-foreground">No sorts. Tasks keep their manual order (drag to reorder).</p>}
          {cfg.sorts.map((s, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <div className="flex flex-col">
                <button type="button" disabled={i === 0} aria-label="Move up" onClick={() => { const n = [...cfg.sorts]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; set(n); }} className="text-muted-foreground hover:text-foreground disabled:opacity-20"><ArrowUp className="h-3 w-3" /></button>
                <button type="button" disabled={i === cfg.sorts.length - 1} aria-label="Move down" onClick={() => { const n = [...cfg.sorts]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; set(n); }} className="text-muted-foreground hover:text-foreground disabled:opacity-20"><ArrowDown className="h-3 w-3" /></button>
              </div>
              <select className={cn(selCls, "min-w-0 flex-1")} value={s.prop} aria-label="Sort by" onChange={(e) => set(cfg.sorts.map((x, j) => (j === i ? { ...x, prop: e.target.value } : x)))}>{sortable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select className={selCls} value={s.dir} aria-label="Direction" onChange={(e) => set(cfg.sorts.map((x, j) => (j === i ? { ...x, dir: e.target.value as "asc" | "desc" } : x)))}><option value="asc">Ascending</option><option value="desc">Descending</option></select>
              <button type="button" aria-label="Remove sort" onClick={() => set(cfg.sorts.filter((_, j) => j !== i))} className="rounded p-1.5 text-muted-foreground hover:bg-white/10"><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <div className="flex gap-1">
            <button type="button" onClick={() => set([...cfg.sorts, { prop: sortable.find((p) => !cfg.sorts.some((s) => s.prop === p.id))?.id ?? "title", dir: "asc" }])} className={smallBtn}><Plus className="h-3.5 w-3.5" />Add sort</button>
            {cfg.sorts.length > 0 && <button type="button" onClick={() => set([])} className={cn(smallBtn, "ml-auto")}><Trash2 className="h-3.5 w-3.5" />Delete sorts</button>}
          </div>
        </div>
      )}
    </PopButton>
  );
}

export function GroupButton({ cfg, setCfg, type }: { cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void; type: ViewType }) {
  const db = useDb();
  const opts = db.props.filter(groupable);
  const cur = cfg.groupBy ? db.props.find((p) => p.id === cfg.groupBy!.prop) : undefined;
  return (
    <PopButton width={260} align="end" active={!!cur} className={smallBtn} title="Group" label={<><Layers className="h-4 w-4" /><span className="hidden md:inline">{cur ? `Group: ${cur.name}` : "Group"}</span></>}>
      {(close) => (
        <div>
          <MenuLabel>Group by</MenuLabel>
          {type !== "board" && <MenuItem onClick={() => { setCfg({ groupBy: null }); close(); }} hint={!cur ? <Check className="h-3.5 w-3.5" /> : undefined}>None</MenuItem>}
          {opts.map((p) => <MenuItem key={p.id} onClick={() => { setCfg({ groupBy: { prop: p.id, hideEmpty: cfg.groupBy?.hideEmpty }, collapsed: [] }); close(); }} hint={cur?.id === p.id ? <Check className="h-3.5 w-3.5" /> : undefined}><span className="flex items-center gap-2"><PropIcon type={p.type} />{p.name}</span></MenuItem>)}
          {cur && <><MenuSep /><MenuItem icon={cfg.groupBy?.hideEmpty ? Eye : EyeOff} onClick={() => setCfg({ groupBy: { ...cfg.groupBy!, hideEmpty: !cfg.groupBy?.hideEmpty } })}>{cfg.groupBy?.hideEmpty ? "Show empty groups" : "Hide empty groups"}</MenuItem></>}
        </div>
      )}
    </PopButton>
  );
}

function PropertyEdit({ prop, close }: { prop: PropDef; close: () => void }) {
  const db = useDb();
  const id = prop.id.replace(/^c:/, "");
  const [name, setName] = useState(prop.name);
  return (
    <div className="space-y-1 p-1">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { db.editProperty(id, { name: name.trim() }); close(); } }} onBlur={() => name.trim() && name !== prop.name && db.editProperty(id, { name: name.trim() })} className={fieldCls} aria-label="Property name" />
      <MenuLabel>Type</MenuLabel>
      {PROP_TYPES.map((t) => <MenuItem key={t} onClick={() => { if (t !== prop.type && confirm(`Change “${prop.name}” to ${TYPE_LABEL[t]}? Existing values are cleared.`)) { db.editProperty(id, { type: t }); close(); } }} hint={prop.type === t ? <Check className="h-3.5 w-3.5" /> : undefined}><span className="flex items-center gap-2"><PropIcon type={t} />{TYPE_LABEL[t]}</span></MenuItem>)}
      <MenuSep />
      <MenuItem icon={Trash2} danger onClick={() => { if (confirm(`Delete the property “${prop.name}” and its values from every task?`)) { db.deleteProperty(id); close(); } }}>Delete property</MenuItem>
    </div>
  );
}

export function NewProperty({ onDone }: { onDone?: (p: PropDef) => void }) {
  const db = useDb();
  const [name, setName] = useState("");
  const [type, setType] = useState<CustomType>("text");
  const add = async () => { const p = await db.addProperty(name.trim() || TYPE_LABEL[type], type); if (p) { setName(""); onDone?.({ id: `c:${p.id}`, name: p.name, type: p.type, options: p.options }); } };
  return (
    <div className="space-y-1 p-1">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Property name" className={fieldCls} aria-label="New property name" />
      <div className="grid grid-cols-2 gap-0.5">
        {PROP_TYPES.map((t) => <button key={t} type="button" onClick={() => setType(t)} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/[0.06]", type === t && "bg-white/[0.08]")}><PropIcon type={t} />{TYPE_LABEL[t]}</button>)}
      </div>
      <button type="button" onClick={add} className="mt-1 h-8 w-full rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90">Add property</button>
    </div>
  );
}

export function PropertiesButton({ cfg, setCfg }: { cfg: ViewConfig; setCfg: (c: Partial<ViewConfig>) => void }) {
  const db = useDb();
  const list = orderedProps(db.props, cfg);
  const [drag, setDrag] = useState<string | null>(null);
  const [mode, setMode] = useState<"list" | "new" | string>("list");
  const move = (from: string, to: string) => {
    const ids = list.map((p) => p.id);
    const a = ids.indexOf(from), b = ids.indexOf(to);
    if (a < 1 || b < 1) return;
    ids.splice(b, 0, ids.splice(a, 1)[0]);
    setCfg({ order: ids });
  };
  return (
    <PopButton width={300} align="end" className={smallBtn} title="Properties" label={<><Settings2 className="h-4 w-4" /><span className="hidden lg:inline">Properties</span></>}>
      {() => mode === "new" ? <NewProperty onDone={() => setMode("list")} /> : mode !== "list" ? <PropertyEdit prop={db.props.find((p) => p.id === mode)!} close={() => setMode("list")} /> : (
        <div>
          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-muted-foreground">Shown in this view
            <span className="flex gap-2"><button type="button" className="hover:text-foreground" onClick={() => setCfg({ hidden: [] })}>Show all</button><button type="button" className="hover:text-foreground" onClick={() => setCfg({ hidden: list.filter((p) => p.id !== "title").map((p) => p.id) })}>Hide all</button></span>
          </div>
          {list.map((p) => (
            <div key={p.id} draggable={p.id !== "title"} onDragStart={() => setDrag(p.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag) move(drag, p.id); setDrag(null); }}
              className={cn("group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white/[0.05]", drag === p.id && "opacity-50")}>
              <GripVertical className={cn("h-3.5 w-3.5 cursor-grab text-muted-foreground/60", p.id === "title" && "invisible")} />
              <PropIcon type={p.type} />
              <span className={cn("min-w-0 flex-1 truncate text-sm", p.hidden && "text-muted-foreground")}>{p.name}</span>
              {!p.builtin && db.canEdit && <button type="button" aria-label={`Edit ${p.name}`} onClick={() => setMode(p.id)} className="rounded p-1 text-muted-foreground opacity-0 hover:bg-white/10 group-hover:opacity-100 focus:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>}
              {p.id !== "title" && <button type="button" aria-label={p.hidden ? `Show ${p.name}` : `Hide ${p.name}`} onClick={() => setCfg({ hidden: p.hidden ? cfg.hidden.filter((x) => x !== p.id) : [...cfg.hidden, p.id] })} className="rounded p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground">{p.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>}
            </div>
          ))}
          {db.canEdit && <><MenuSep /><MenuItem icon={Plus} onClick={() => setMode("new")}>New property</MenuItem></>}
        </div>
      )}
    </PopButton>
  );
}

/** "…" menu for the current view: name, layout, layout options, duplicate, delete, export. */
export function ViewMenu({ view, setView, onDuplicate, onDelete, onExport, canDelete }: { view: View; setView: (p: { name?: string; type?: ViewType; config?: Partial<ViewConfig> }) => void; onDuplicate: () => void; onDelete: () => void; onExport: () => void; canDelete: boolean }) {
  const db = useDb();
  const [name, setName] = useState(view.name);
  const cfg = view.config;
  const dateProps = db.props.filter((p) => p.type === "date" || p.type === "created_time" || p.type === "updated_time");
  return (
    <PopButton width={280} align="end" className={smallBtn} title="View options" label={<ChevronDown className="h-4 w-4" />}>
      {(close) => (
        <div>
          {db.canEdit && <div className="p-1"><input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== view.name && setView({ name: name.trim() })} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()} className={fieldCls} aria-label="View name" /></div>}
          <MenuLabel>Layout</MenuLabel>
          <div className="grid grid-cols-3 gap-1 px-1 pb-1">
            {(Object.keys(VIEW_LABEL) as ViewType[]).map((t) => { const I = VIEW_ICON[t]; return <button key={t} type="button" onClick={() => setView({ type: t, ...(t === "board" && !cfg.groupBy ? { config: { groupBy: { prop: "status" } } } : {}) })} className={cn("flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-xs", view.type === t ? "border-brand/60 bg-white/[0.06] text-foreground" : "border-white/10 text-muted-foreground hover:bg-white/[0.04]")}><I className="h-4 w-4" />{VIEW_LABEL[t]}</button>; })}
          </div>
          {(view.type === "calendar" || view.type === "timeline") && <><MenuLabel>Show by</MenuLabel><div className="px-1 pb-1"><select className={cn(selCls, "w-full")} value={cfg.dateProp} onChange={(e) => setView({ config: { dateProp: e.target.value } })} aria-label="Date property">{dateProps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></>}
          {(view.type === "board" || view.type === "gallery") && <><MenuLabel>Card size</MenuLabel><div className="flex gap-1 px-1 pb-1">{(["small", "medium", "large"] as const).map((s) => <button key={s} type="button" onClick={() => setView({ config: { cardSize: s } })} className={cn("flex-1 rounded-md border px-2 py-1 text-xs capitalize", cfg.cardSize === s ? "border-brand/60 text-foreground" : "border-white/10 text-muted-foreground")}>{s}</button>)}</div></>}
          <MenuSep />
          {view.type === "table" && <MenuItem onClick={() => setView({ config: { wrap: !cfg.wrap } })} hint={cfg.wrap ? <Check className="h-3.5 w-3.5" /> : undefined}>Wrap cells</MenuItem>}
          <MenuItem onClick={() => setView({ config: { showSubtasks: !cfg.showSubtasks } })} hint={cfg.showSubtasks ? <Check className="h-3.5 w-3.5" /> : undefined}>Show sub-tasks as rows</MenuItem>
          <MenuItem icon={Download} onClick={() => { onExport(); close(); }}>Export view as CSV</MenuItem>
          {db.canEdit && <MenuItem icon={Copy} onClick={() => { onDuplicate(); close(); }}>Duplicate view</MenuItem>}
          {db.canEdit && canDelete && <MenuItem icon={Trash2} danger onClick={() => { if (confirm(`Delete the view “${view.name}”? Tasks are not affected.`)) { onDelete(); close(); } }}>Delete view</MenuItem>}
        </div>
      )}
    </PopButton>
  );
}
