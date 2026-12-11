"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Copy, FileText, Flag, Plus, Search, Tag, Trash2, Undo2, User, X, CircleDot } from "lucide-react";
import {
  addDays, applyPatch, builtinProps, effectiveStatus, getValue, groupRows, inversePatch, normalizeConfig, PRIORITY_OPTIONS, randomId, viewRows, VIEW_TYPES,
  type Color, type Ctx, type CustomType, type FilterGroup, type Option, type PropDef, type Row, type StatusOption, type View, type ViewConfig, type ViewType,
} from "@/lib/task-db";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { api, Db, type CustomProp, type DbApi, type Member, type OpenMode, type Template } from "./store";
import { Chip, MenuItem, MenuLabel, MenuSep, PopButton, smallBtn } from "./ui";
import { FilterButton, FilterPills, GroupButton, PropertiesButton, SortButton, ViewMenu } from "./toolbar";
import { BoardView, filterInit, GalleryView, ListView, TableView, type Selection, type ViewProps } from "./views";
import { CalendarView, TimelineView } from "./calendar";
import { TaskPage } from "./task-page";
import { OptionsEditor, PersonEditor, StatusEditor, todayKey, zonedIso } from "./cells";
import { VIEW_ICON, VIEW_LABEL } from "./view-icons";

type Props = {
  rows: Row[]; views: View[]; custom: CustomProp[]; statuses: StatusOption[]; tags: Option[]; members: Member[]; meetings: Option[]; projects: Option[]; templates: Template[];
  me: string; tz: string; canEdit: boolean; initialOpen?: { id: string; mode: OpenMode } | null; urlFilter?: FilterGroup | null; urlFilterLabel?: string; initialQuery?: string; autoNew?: boolean; header?: React.ReactNode;
};
type Undo = { label: string; run: () => void | Promise<void> };
const PALETTE: Color[] = ["blue", "green", "purple", "orange", "pink", "yellow", "red", "brown", "gray"];
const pickColor = (n: number) => PALETTE[n % PALETTE.length];

export function TaskDatabase(p: Props) {
  const [rows, setRows] = useState(p.rows);
  const [views, setViews] = useState<View[]>(p.views);
  const [custom, setCustom] = useState(p.custom);
  const [statuses, setStatuses] = useState(p.statuses);
  const [tags, setTags] = useState(p.tags);
  const [projects, setProjects] = useState(p.projects);
  const [templates, setTemplates] = useState(p.templates);
  const [active, setActive] = useState<string>(() => p.views[0]?.id ?? "");
  const [q, setQ] = useState(p.initialQuery ?? "");
  const [searchOpen, setSearchOpen] = useState(!!p.initialQuery);
  const [urlFilter, setUrlFilter] = useState(p.urlFilter ?? null);
  const [openState, setOpenState] = useState(p.initialOpen ?? null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [snack, setSnack] = useState<{ text: string; undo?: () => void } | null>(null);
  const undoStack = useRef<Undo[]>([]);
  const pending = useRef(new Map<string, number>());
  const rowsRef = useRef(rows); rowsRef.current = rows;
  const lastSel = useRef<string | null>(null);
  const snackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Remember the last view per browser; ?v= in the URL wins.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    try {
      const fromUrl = new URLSearchParams(location.search).get("v");
      const saved = fromUrl ?? localStorage.getItem("tasks:view");
      if (saved && p.views.some((v) => v.id === saved)) setActive(saved);
    } catch { /* storage blocked */ }
    restored.current = true;
  }, [p.views]);
  useEffect(() => { document.querySelector(`[data-view-tab="${active}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [active]);
  const pickView = (id: string) => { setActive(id); try { localStorage.setItem("tasks:view", id); } catch { /* ignore */ } };

  const meetings = p.meetings;
  const props: PropDef[] = useMemo(() => [
    ...builtinProps({ statuses, tags, projects, meetings }),
    ...custom.map((c) => ({ id: `c:${c.id}`, name: c.name, type: c.type, options: c.options })),
  ], [statuses, tags, projects, meetings, custom]);
  const ctx: Ctx = useMemo(() => ({ statuses, me: p.me, tz: p.tz, members: p.members }), [statuses, p.me, p.tz, p.members]);

  const showSnack = useCallback((text: string, undo?: () => void) => {
    clearTimeout(snackTimer.current);
    setSnack({ text, undo });
    snackTimer.current = setTimeout(() => setSnack(null), 9000);
  }, []);
  const pushUndo = useCallback((u: Undo) => { undoStack.current = [...undoStack.current.slice(-49), u]; }, []);

  /* ----- task mutations ----- */
  const mergeServer = useCallback((r: Row) => { if (!pending.current.get(r.id)) setRows((rs) => rs.map((x) => (x.id === r.id ? { ...r, comments: x.comments } : x))); }, []);
  const update = useCallback((id: string, patch: Record<string, unknown>, opts: { quiet?: boolean; label?: string } = {}) => {
    const prev = rowsRef.current.find((r) => r.id === id);
    if (!prev) return;
    const next = applyPatch(prev, patch, statuses, p.members);
    setRows((rs) => rs.map((r) => (r.id === id ? next : r)));
    if (!opts.quiet) pushUndo({ label: opts.label ?? `edit to “${prev.title}”`, run: () => update(id, inversePatch(prev, patch), { quiet: true }) });
    pending.current.set(id, (pending.current.get(id) ?? 0) + 1);
    api<{ row: Row }>(`/api/tasks/${id}`, "PATCH", patch)
      .then((r) => { pending.current.set(id, (pending.current.get(id) ?? 1) - 1); mergeServer(r.row); })
      .catch((e) => { pending.current.set(id, (pending.current.get(id) ?? 1) - 1); setRows((rs) => rs.map((r) => (r.id === id ? prev : r))); toast((e as Error).message || "Could not save", "error"); });
  }, [statuses, p.members, pushUndo, mergeServer]);

  const bulk = useCallback(async (items: { id: string; patch: Record<string, unknown> }[]) => {
    try {
      const r = await api<{ rows: Row[] }>("/api/tasks/bulk", "POST", { action: "update", items });
      setRows((rs) => rs.map((x) => { const s = r.rows.find((y) => y.id === x.id); return s ? { ...s, comments: x.comments } : x; }));
    } catch (e) { toast((e as Error).message, "error"); }
  }, []);
  const updateMany = useCallback((ids: string[], patch: Record<string, unknown>, label = "Updated") => {
    const before = rowsRef.current.filter((r) => ids.includes(r.id));
    setRows((rs) => rs.map((r) => (ids.includes(r.id) ? applyPatch(r, patch, statuses, p.members) : r)));
    const inverse = before.map((r) => ({ id: r.id, patch: inversePatch(r, patch) }));
    const undo = () => { setRows((rs) => rs.map((r) => before.find((b) => b.id === r.id) ?? r)); bulk(inverse); };
    const what = `${label} ${ids.length} ${ids.length === 1 ? "task" : "tasks"}`;
    pushUndo({ label: what.toLowerCase(), run: undo });
    showSnack(what, undo);
    bulk(ids.map((id) => ({ id, patch })));
  }, [statuses, p.members, pushUndo, showSnack, bulk]);
  const setOrders = useCallback((items: { id: string; sortOrder: number }[]) => {
    setRows((rs) => rs.map((r) => { const it = items.find((i) => i.id === r.id); return it ? { ...r, sortOrder: it.sortOrder } : r; }));
    bulk(items.map((i) => ({ id: i.id, patch: { sortOrder: i.sortOrder } })));
  }, [bulk]);

  const open = useCallback((id: string | null, mode?: OpenMode) => {
    setOpenState((cur) => (id ? { id, mode: mode ?? cur?.mode ?? "peek" } : null));
    try {
      const u = new URL(location.href);
      if (u.pathname.startsWith("/tasks/")) u.pathname = "/tasks";
      u.searchParams.delete("new");
      if (id) { u.searchParams.set("open", id); if ((mode ?? "peek") === "full") u.searchParams.set("full", "1"); else u.searchParams.delete("full"); }
      else { u.searchParams.delete("open"); u.searchParams.delete("full"); }
      history.replaceState(history.state, "", u.toString());
    } catch { /* ignore */ }
  }, []);

  const removeLocal = (ids: string[]) => setRows((rs) => rs.filter((r) => !ids.includes(r.id)));
  const remove = useCallback(async (ids: string[]) => {
    const gone = rowsRef.current.filter((r) => ids.includes(r.id));
    removeLocal(ids);
    setSelected(new Set());
    try {
      const r = await api<{ snapshots: Record<string, unknown>[] }>("/api/tasks/bulk", "POST", { action: "delete", ids });
      const undo = async () => {
        try { await api("/api/tasks/bulk", "POST", { action: "restore", snapshots: r.snapshots }); setRows((rs) => [...rs, ...gone.filter((g) => !rs.some((x) => x.id === g.id))]); toast("Restored"); }
        catch (e) { toast((e as Error).message, "error"); }
      };
      pushUndo({ label: `deleted ${ids.length} ${ids.length === 1 ? "task" : "tasks"}`, run: undo });
      showSnack(`Deleted ${ids.length} ${ids.length === 1 ? "task" : "tasks"}`, undo);
    } catch (e) { setRows((rs) => [...rs, ...gone]); toast((e as Error).message, "error"); }
  }, [pushUndo, showSnack]);

  const duplicate = useCallback(async (ids: string[]) => {
    try {
      const r = await api<{ rows: Row[] }>("/api/tasks/bulk", "POST", { action: "duplicate", ids });
      setRows((rs) => [...rs, ...r.rows]);
      const newIds = r.rows.map((x) => x.id);
      const undo = async () => { removeLocal(newIds); await api("/api/tasks/bulk", "POST", { action: "delete", ids: newIds }).catch(() => undefined); };
      pushUndo({ label: "duplicated tasks", run: undo });
      showSnack(`Duplicated ${r.rows.length} ${r.rows.length === 1 ? "task" : "tasks"}`, undo);
    } catch (e) { toast((e as Error).message, "error"); }
  }, [pushUndo, showSnack]);

  const create = useCallback(async (init: Record<string, unknown> = {}, opts: { open?: boolean | OpenMode; templateId?: string } = {}) => {
    try {
      const r = await api<{ row: Row }>("/api/tasks", "POST", { ...init, title: (init.title as string) || "", templateId: opts.templateId });
      setRows((rs) => [...rs, r.row]);
      pushUndo({ label: "new task", run: async () => { removeLocal([r.row.id]); await api("/api/tasks/bulk", "POST", { action: "delete", ids: [r.row.id] }).catch(() => undefined); } });
      if (opts.open) open(r.row.id, opts.open === true ? "peek" : opts.open);
      return r.row;
    } catch (e) { toast((e as Error).message, "error"); return null; }
  }, [pushUndo, open]);

  const undo = useCallback(() => {
    const u = undoStack.current.pop();
    if (!u) return toast("Nothing to undo", "info");
    void u.run();
    showSnack(`Undone: ${u.label}`);
  }, [showSnack]);

  /* ----- schema mutations ----- */
  const saveStatuses = useCallback(async (s: StatusOption[]) => {
    const prev = statuses;
    setStatuses(s);
    try { await api("/api/tasks/schema", "PATCH", { statuses: s }); return true; } catch (e) { setStatuses(prev); toast((e as Error).message, "error"); return false; }
  }, [statuses]);
  const saveOptions = useCallback(async (prop: PropDef, options: Option[]) => {
    try {
      if (prop.id === "tags") { setTags(options); await api("/api/tasks/schema", "PATCH", { tags: options }); }
      else if (prop.id.startsWith("c:")) { const id = prop.id.slice(2); setCustom((cs) => cs.map((c) => (c.id === id ? { ...c, options } : c))); await api(`/api/tasks/properties/${id}`, "PATCH", { options }); }
      else if (prop.id === "project") setProjects(options);
    } catch (e) { toast((e as Error).message, "error"); }
  }, []);
  const addOption = useCallback(async (prop: PropDef, name: string): Promise<Option | null> => {
    const list = prop.options ?? [];
    const o: Option = { id: prop.id === "project" ? name : randomId("o"), name, color: prop.id === "project" ? "gray" : pickColor(list.length) };
    await saveOptions(prop, [...list, o]);
    return o;
  }, [saveOptions]);
  const addProperty = useCallback(async (name: string, type: CustomType) => {
    try { const r = await api<{ property: CustomProp }>("/api/tasks/properties", "POST", { name, type }); setCustom((c) => [...c, r.property]); toast(`Added “${name}”`); return r.property; }
    catch (e) { toast((e as Error).message, "error"); return null; }
  }, []);
  const editProperty = useCallback(async (id: string, patch: { name?: string; type?: CustomType; options?: Option[] }) => {
    setCustom((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    if (patch.type) setRows((rs) => rs.map((r) => (id in r.props ? { ...r, props: { ...r.props, [id]: null } } : r)));
    try { await api(`/api/tasks/properties/${id}`, "PATCH", patch); } catch (e) { toast((e as Error).message, "error"); }
  }, []);
  const deleteProperty = useCallback(async (id: string) => {
    setCustom((cs) => cs.filter((c) => c.id !== id));
    try { await api(`/api/tasks/properties/${id}`, "DELETE"); } catch (e) { toast((e as Error).message, "error"); }
  }, []);
  const saveTemplate = useCallback(async (name: string, data: Record<string, unknown>) => {
    try { const r = await api<{ template: Template }>("/api/tasks/templates", "POST", { name, data }); setTemplates((t) => [...t, r.template]); toast(`Template “${name}” saved`); }
    catch (e) { toast((e as Error).message, "error"); }
  }, []);
  const deleteTemplate = useCallback(async (id: string) => {
    setTemplates((t) => t.filter((x) => x.id !== id));
    try { await api(`/api/tasks/templates/${id}`, "DELETE"); } catch (e) { toast((e as Error).message, "error"); }
  }, []);

  const dbApi: DbApi = {
    rows, props, custom, statuses, tags, members: p.members, meetings, templates, ctx, canEdit: p.canEdit,
    update, updateMany, setOrders, create, remove, duplicate, open, saveStatuses, addOption, saveOptions, addProperty, editProperty, deleteProperty, saveTemplate, deleteTemplate, undo,
    local: (id, partial) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...partial } : r))),
  };

  /* ----- views ----- */
  const view = views.find((v) => v.id === active) ?? views[0];
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setView = useCallback((patch: { name?: string; type?: ViewType; config?: Partial<ViewConfig> }) => {
    if (!view) return;
    const type = patch.type ?? view.type;
    const config = normalizeConfig({ ...view.config, ...patch.config, ...(patch.type === "board" && !view.config.groupBy && !patch.config?.groupBy ? { groupBy: { prop: "status" } } : {}) }, type);
    setViews((vs) => vs.map((v) => (v.id === view.id ? { ...v, name: patch.name ?? v.name, type, config } : v)));
    if (!p.canEdit) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { api(`/api/tasks/views/${view.id}`, "PATCH", { name: patch.name, type: patch.type, config }).catch((e) => toast((e as Error).message, "error")); }, patch.config ? 500 : 0);
  }, [view, p.canEdit]);
  const setCfg = useCallback((c: Partial<ViewConfig>) => setView({ config: c }), [setView]);
  const addView = async (type: ViewType, base?: View) => {
    try {
      const r = await api<{ view: View }>("/api/tasks/views", "POST", { name: base ? `${base.name} copy` : VIEW_LABEL[type], type, config: base?.config ?? (type === "board" ? { groupBy: { prop: "status" } } : {}) });
      setViews((vs) => [...vs, r.view]); pickView(r.view.id);
    } catch (e) { toast((e as Error).message, "error"); }
  };
  const deleteView = async () => {
    if (!view || views.length < 2) return;
    const id = view.id;
    setViews((vs) => vs.filter((v) => v.id !== id)); pickView(views.find((v) => v.id !== id)!.id);
    try { await api(`/api/tasks/views/${id}`, "DELETE"); } catch (e) { toast((e as Error).message, "error"); }
  };

  const cfg = view?.config ?? normalizeConfig({}, "table");
  const visibleRows = useMemo(() => (view ? viewRows(rows, cfg, props, ctx, q, urlFilter) : []), [rows, cfg, props, ctx, q, urlFilter, view]);
  const grouping = view?.type === "board" ? cfg.groupBy ?? { prop: "status" } : view?.type === "calendar" ? null : cfg.groupBy;
  const groups = useMemo(() => groupRows(visibleRows, grouping, props, ctx), [visibleRows, grouping, props, ctx]);
  const groupProp = grouping ? props.find((x) => x.id === grouping.prop) : undefined;
  const siblings = useMemo(() => { const seen = new Set<string>(); return groups.flatMap((g) => g.rows.map((r) => r.id)).filter((id) => !seen.has(id) && !!seen.add(id)); }, [groups]);

  /* ----- selection ----- */
  const sel: Selection = {
    ids: selected,
    toggle: (id, range, list) => {
      setSelected((s) => {
        const n = new Set(s);
        if (range && lastSel.current && list) {
          const a = list.indexOf(lastSel.current), b = list.indexOf(id);
          if (a !== -1 && b !== -1) { for (const x of list.slice(Math.min(a, b), Math.max(a, b) + 1)) n.add(x); return n; }
        }
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
      });
      lastSel.current = id;
    },
    set: (ids) => setSelected(new Set(ids)),
  };
  useEffect(() => { setSelected((s) => { const n = new Set([...s].filter((id) => rows.some((r) => r.id === id))); return n.size === s.size ? s : n; }); }, [rows]);

  /* ----- keyboard ----- */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if (typing || document.querySelector("[data-pop-level]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (e.key === "Escape" && selected.size && !openState) setSelected(new Set());
      else if ((e.key === "Delete" || e.key === "Backspace") && selected.size && !openState && p.canEdit) { e.preventDefault(); if (confirm(`Delete ${selected.size} selected ${selected.size === 1 ? "task" : "tasks"}?`)) remove([...selected]); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && !openState && (view?.type === "table" || view?.type === "list")) { e.preventDefault(); setSelected(new Set(siblings)); }
      else if (e.key === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !openState && p.canEdit) { e.preventDefault(); create({ ...filterInit(cfg, props, p.me), title: "" }, { open: "peek" }); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, selected, openState, remove, create, cfg, props, p.me, p.canEdit, view?.type, siblings]);

  // ?new=1 (command palette "New task"): open a fresh task once.
  const didNew = useRef(false);
  useEffect(() => { if (p.autoNew && p.canEdit && !didNew.current) { didNew.current = true; create({ title: "" }, { open: "peek" }); } }, [p.autoNew, p.canEdit, create]);

  const exportCsv = () => {
    const cols = props.filter((x) => x.id === "title" || !cfg.hidden.includes(x.id));
    const text = (r: Row, x: PropDef): string => {
      const v = getValue(r, x, ctx);
      if (x.type === "status") return effectiveStatus(r, statuses).name;
      if (Array.isArray(v)) return v.map((id) => x.options?.find((o) => o.id === id)?.name ?? p.members.find((m) => m.id === id)?.name ?? id).join(", ");
      if (x.options && v) return x.options.find((o) => o.id === v)?.name ?? String(v);
      if ((x.type === "created_by" || x.type === "updated_by") && v) return p.members.find((m) => m.id === v)?.name ?? "";
      return v === null || v === undefined ? "" : String(v);
    };
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const csv = [cols.map((c) => esc(c.name)).join(","), ...visibleRows.map((r) => cols.map((c) => esc(text(r, c))).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${(view?.name ?? "tasks").replace(/[^\w]+/g, "-")}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  if (!view) return null;
  const vp: ViewProps = { view, rows: visibleRows, groups, groupProp, setCfg, sel };
  const Body = { table: TableView, board: BoardView, list: ListView, gallery: GalleryView, calendar: CalendarView, timeline: TimelineView }[view.type];
  const full = openState?.mode === "full";
  const statusProp = props.find((x) => x.id === "status")!;
  const fakeRow = rows[0] ?? ({ id: "", status: "TODO", statusKey: null } as unknown as Row);
  const ids = [...selected];

  return (
    <Db.Provider value={dbApi}>
      {full && openState ? <TaskPage id={openState.id} mode="full" onMode={(m) => open(openState.id, m)} siblings={siblings} /> : <>
        {p.header}
        {/* view tabs + toolbar */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-white/[0.07]">
          <div role="tablist" aria-label="Views" className="-mb-px flex w-full min-w-0 items-center gap-0.5 overflow-x-auto xl:w-auto xl:flex-1">
            {views.map((v) => { const I = VIEW_ICON[v.type]; return (
              <button key={v.id} data-view-tab={v.id} role="tab" aria-selected={v.id === view.id} type="button" onClick={() => { pickView(v.id); setSelected(new Set()); }}
                className={cn("flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-sm", v.id === view.id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                <I className="h-4 w-4" />{v.name}
              </button>
            ); })}
            {p.canEdit && (
              <PopButton width={220} title="Add a view" className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.06] hover:text-foreground" label={<Plus className="h-4 w-4" />}>
                {(c) => <div><MenuLabel>Add a view</MenuLabel>{VIEW_TYPES.map((t) => <MenuItem key={t} icon={VIEW_ICON[t]} onClick={() => { addView(t); c(); }}>{VIEW_LABEL[t]}</MenuItem>)}</div>}
              </PopButton>
            )}
          </div>
          <div className="flex w-full flex-wrap items-center justify-end gap-0.5 py-1.5 xl:w-auto xl:py-0">
            <div className="flex items-center">
              {searchOpen ? (
                <span className="flex h-8 items-center gap-1 rounded-lg bg-white/[0.05] px-2">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setQ(""); setSearchOpen(false); } }} placeholder="Search…" aria-label="Search tasks" className="w-28 bg-transparent text-sm outline-none sm:w-40" />
                  <button type="button" aria-label="Clear search" onClick={() => { setQ(""); setSearchOpen(false); }} className="text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
                </span>
              ) : <button type="button" className={smallBtn} onClick={() => setSearchOpen(true)} aria-label="Search" title="Search"><Search className="h-4 w-4" /></button>}
            </div>
            <FilterButton cfg={cfg} setCfg={setCfg} />
            <SortButton cfg={cfg} setCfg={setCfg} />
            {view.type !== "calendar" && <GroupButton cfg={cfg} setCfg={setCfg} type={view.type} />}
            <PropertiesButton cfg={cfg} setCfg={setCfg} />
            <ViewMenu key={view.id} view={view} setView={setView} canDelete={views.length > 1} onDelete={deleteView} onDuplicate={() => addView(view.type, view)} onExport={exportCsv} />
            {p.canEdit && (
              <span className="ml-1 flex">
                <button type="button" onClick={() => create({ ...filterInit(cfg, props, p.me), title: "" }, { open: "peek" })} className="flex h-8 items-center gap-1.5 rounded-l-lg bg-primary pl-3 pr-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" /><span>New</span></button>
                <PopButton width={260} align="end" title="New from template" className="flex h-8 items-center rounded-r-lg border-l border-black/20 bg-primary px-1.5 text-primary-foreground hover:bg-primary/90" label={<ChevronDown className="h-4 w-4" />}>
                  {(c) => (
                    <div>
                      <MenuLabel>Templates</MenuLabel>
                      <MenuItem icon={FileText} onClick={() => { create({ ...filterInit(cfg, props, p.me), title: "" }, { open: "peek" }); c(); }}>Empty task</MenuItem>
                      {templates.map((t) => (
                        <div key={t.id} className="group flex items-center">
                          <div className="flex-1"><MenuItem icon={FileText} onClick={() => { create({ ...filterInit(cfg, props, p.me) }, { open: "peek", templateId: t.id }); c(); }}>{t.name}</MenuItem></div>
                          <button type="button" aria-label={`Delete template ${t.name}`} onClick={() => { if (confirm(`Delete the template “${t.name}”?`)) deleteTemplate(t.id); }} className="mr-1 rounded p-1 text-muted-foreground opacity-0 hover:bg-white/10 hover:text-red-300 group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      ))}
                      <MenuSep />
                      <p className="px-2 py-1.5 text-xs leading-5 text-muted-foreground">{templates.length ? "" : "No templates yet. "}Open a task and choose ⋯ → Save as template to add one.</p>
                    </div>
                  )}
                </PopButton>
              </span>
            )}
          </div>
        </div>
        <div className="pt-3">
          {urlFilter && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 pl-2.5 pr-1 text-amber-200">{p.urlFilterLabel ?? "Filtered from a link"}
                <button type="button" aria-label="Clear link filter" onClick={() => { setUrlFilter(null); try { const u = new URL(location.href); ["project", "owner", "meeting", "filter", "due", "status", "priority"].forEach((k) => u.searchParams.delete(k)); history.replaceState(history.state, "", u.toString()); } catch { /* ignore */ } }} className="rounded-full p-0.5 hover:bg-white/10"><X className="h-3 w-3" /></button>
              </span>
            </div>
          )}
          <FilterPills cfg={cfg} setCfg={setCfg} />
          <Body {...vp} />
          {!visibleRows.length && rows.length > 0 && view.type !== "calendar" && view.type !== "timeline" && <p className="py-6 text-center text-sm text-muted-foreground">No tasks match this view{q ? ` and “${q}”` : ""}.</p>}
        </div>
      </>}
      {openState && !full && <TaskPage id={openState.id} mode="peek" onMode={(m) => open(openState.id, m)} siblings={siblings} />}

      {/* bulk actions */}
      {selected.size > 0 && !openState && (
        <div role="toolbar" aria-label="Bulk actions" className="fixed inset-x-2 bottom-4 z-40 mx-auto flex max-w-fit flex-wrap items-center justify-center gap-0.5 rounded-xl border border-white/10 bg-card px-2 py-1.5 shadow-2xl shadow-black/60 sm:inset-x-0">
          <span className="px-2 text-sm font-medium text-sky-300">{selected.size} selected</span>
          {p.canEdit && <>
            <PopButton width={240} className={smallBtn} title="Set status" label={<><CircleDot className="h-4 w-4" /><span className="hidden sm:inline">Status</span></>}>{(c) => <StatusEditor row={fakeRow} prop={statusProp} close={c} onPick={(id) => updateMany(ids, { statusKey: id }, "Updated status of")} />}</PopButton>
            <PopButton width={280} className={smallBtn} title="Set assignee" label={<><User className="h-4 w-4" /><span className="hidden sm:inline">Assignee</span></>}>{(c) => <PersonEditor row={fakeRow} prop={props.find((x) => x.id === "assignees")!} close={c} value={[]} onPick={(v) => { updateMany(ids, { assigneeIds: v }, "Reassigned"); c(); }} />}</PopButton>
            <PopButton width={200} className={smallBtn} title="Set priority" label={<><Flag className="h-4 w-4" /><span className="hidden sm:inline">Priority</span></>}>{(c) => <div>{PRIORITY_OPTIONS.map((o) => <MenuItem key={o.id} onClick={() => { updateMany(ids, { priority: o.id }, "Updated priority of"); c(); }}><Chip color={o.color}>{o.name}</Chip></MenuItem>)}</div>}</PopButton>
            <PopButton width={240} className={smallBtn} title="Set due date" label={<><CalendarDays className="h-4 w-4" /><span className="hidden sm:inline">Due</span></>}>
              {(c) => { const t = todayKey(p.tz); return (
                <div className="space-y-1 p-1">
                  {[["Today", t], ["Tomorrow", addDays(t, 1)], ["Next week", addDays(t, 7)]].map(([l, d]) => <MenuItem key={l} onClick={() => { updateMany(ids, { due: d }, "Rescheduled"); c(); }}>{l}</MenuItem>)}
                  <input type="date" aria-label="Due date" onChange={(e) => { if (e.target.value) { updateMany(ids, { due: e.target.value }, "Rescheduled"); c(); } }} className="h-8 w-full rounded-md border border-white/10 bg-background px-2 text-sm" />
                  <input type="datetime-local" aria-label="Due date and time" onChange={(e) => { const v = e.target.value; if (v) { updateMany(ids, { due: zonedIso(v.slice(0, 10), v.slice(11, 16), p.tz) }, "Rescheduled"); c(); } }} className="h-8 w-full rounded-md border border-white/10 bg-background px-2 text-sm" />
                  <MenuSep /><MenuItem onClick={() => { updateMany(ids, { due: null }, "Cleared the due date of"); c(); }}>Clear due date</MenuItem>
                </div>
              ); }}
            </PopButton>
            <PopButton width={280} className={smallBtn} title="Set tags" label={<><Tag className="h-4 w-4" /><span className="hidden sm:inline">Tags</span></>}>{(c) => <OptionsEditor row={fakeRow} prop={props.find((x) => x.id === "tags")!} close={c} value={[]} onPick={(v) => { updateMany(ids, { tags: v }, "Tagged"); c(); }} />}</PopButton>
            <button type="button" className={smallBtn} onClick={() => duplicate(ids)} title="Duplicate"><Copy className="h-4 w-4" /><span className="hidden sm:inline">Duplicate</span></button>
            <button type="button" className={cn(smallBtn, "hover:text-red-300")} onClick={() => { if (confirm(`Delete ${ids.length} ${ids.length === 1 ? "task" : "tasks"}? You can undo right after.`)) remove(ids); }} title="Delete"><Trash2 className="h-4 w-4" /><span className="hidden sm:inline">Delete</span></button>
          </>}
          <button type="button" className={smallBtn} onClick={() => setSelected(new Set())} aria-label="Clear selection"><X className="h-4 w-4" /></button>
        </div>
      )}

      {snack && (
        <div role="status" className="fixed bottom-4 left-1/2 z-[65] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/10 bg-card px-4 py-2.5 text-sm shadow-2xl" style={selected.size && !openState ? { bottom: 76 } : undefined}>
          <span>{snack.text}</span>
          {snack.undo && <button type="button" onClick={() => { snack.undo?.(); undoStack.current = undoStack.current.filter((u) => u.run !== snack.undo); setSnack(null); }} className="flex items-center gap-1 font-medium text-sky-300 hover:text-sky-200"><Undo2 className="h-3.5 w-3.5" />Undo</button>}
          <button type="button" aria-label="Dismiss" onClick={() => setSnack(null)} className="text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
    </Db.Provider>
  );
}
