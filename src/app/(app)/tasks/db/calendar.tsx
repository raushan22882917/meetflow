"use client";
import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { addDays, dayKey, effectiveStatus, getValue, patchFor, type PropDef, type Row } from "@/lib/task-db";
import { cn } from "@/lib/utils";
import { todayKey } from "./cells";
import { BAR, Chip, DOT, Popover, smallBtn } from "./ui";
import { useDb, type DbApi } from "./store";
import { filterInit, groupInit, type ViewProps } from "./views";
import { useDnd } from "./drag";

const DAY = 86400_000;
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/** Day span [start, end] of a row for a date property (due can be a range via startAt). */
function spanOf(r: Row, p: PropDef, db: Pick<DbApi, "ctx">): [string, string] | null {
  const v = getValue(r, p, db.ctx) as string | null;
  if (!v) return null;
  const hasTime = p.id === "due" ? r.dueHasTime : p.type !== "date" || v.length > 10;
  const end = dayKey(v, db.ctx.tz, hasTime);
  if (p.id === "due" && r.startAt) { const s = dayKey(r.startAt, db.ctx.tz, false); return s <= end ? [s, end] : [end, end]; }
  return [end, end];
}

/** Patch that moves a row's date (and range) by `delta` days, keeping any time of day. */
function shiftPatch(r: Row, p: PropDef, delta: number, which: "move" | "start" | "end" = "move"): Record<string, unknown> | null {
  if (!delta || p.readonly) return null;
  if (p.id === "due") {
    if (!r.due) return null;
    const due = r.dueHasTime ? new Date(Date.parse(r.due) + delta * DAY).toISOString() : addDays(r.due.slice(0, 10), delta);
    const start0 = r.startAt?.slice(0, 10) ?? null;
    if (which === "end") { const endDay = due.slice(0, 10); return { due: r.dueHasTime ? due : endDay, startAt: start0 && start0 > endDay ? endDay : start0 }; }
    if (which === "start") { const s = addDays(start0 ?? r.due.slice(0, 10), delta); return { due: r.dueHasTime ? r.due : r.due.slice(0, 10), startAt: s > r.due.slice(0, 10) ? r.due.slice(0, 10) : s }; }
    return { due, startAt: start0 ? addDays(start0, delta) : null };
  }
  const v = r.props[p.id.replace(/^c:/, "")] as string | null;
  if (!v) return null;
  return patchFor(p, v.length > 10 ? new Date(Date.parse(v) + delta * DAY).toISOString() : addDays(v.slice(0, 10), delta));
}
function setDayPatch(p: PropDef, day: string): Record<string, unknown> | null {
  if (p.readonly) return null;
  return p.id === "due" ? { due: day } : patchFor(p, day);
}

function Chiplet({ r, dragProps }: { r: Row; dragProps?: Record<string, unknown> }) {
  const db = useDb();
  const s = effectiveStatus(r, db.statuses);
  return (
    <button type="button" {...dragProps} onClick={(e) => { e.stopPropagation(); db.open(r.id); }}
      title={r.title} className={cn("flex w-full items-center gap-1.5 truncate rounded-md border border-white/[0.06] bg-card px-1.5 py-1 text-left text-xs shadow-sm hover:border-white/20", s.group === "DONE" && "text-muted-foreground line-through")}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[s.color])} aria-hidden /><span className="truncate">{r.title || "Untitled"}</span>
    </button>
  );
}

function MoreDay({ rows, label }: { rows: Row[]; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={ref} type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} className="w-full rounded px-1 text-left text-[11px] text-muted-foreground hover:bg-white/[0.05]">{label}</button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={240}><div className="space-y-1 p-1">{rows.map((r) => <Chiplet key={r.id} r={r} />)}</div></Popover>
    </>
  );
}

export function CalendarView({ view, rows }: ViewProps) {
  const db = useDb();
  const cfg = view.config;
  const prop = db.props.find((p) => p.id === cfg.dateProp) ?? db.props.find((p) => p.id === "due")!;
  const today = todayKey(db.ctx.tz);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [mode, setMode] = useState<"month" | "week">("month");
  const [weekStart, setWeekStart] = useState(() => addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7)));
  const editable = db.canEdit && !prop.readonly;

  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const gridStart = mode === "month" ? addDays(first, -lead) : weekStart;
  const daysInMonth = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const n = mode === "month" ? Math.ceil((lead + daysInMonth) / 7) * 7 : 7;
  const days = Array.from({ length: n }, (_, i) => addDays(gridStart, i));

  const byDay = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) {
      const sp = spanOf(r, prop, db);
      if (!sp) continue;
      const len = Math.min(diffDays(sp[0], sp[1]), 62);
      for (let i = 0; i <= len; i++) { const d = addDays(sp[0], i); m.set(d, [...(m.get(d) ?? []), r]); }
    }
    return m;
  }, [rows, prop, db]);
  const undated = rows.filter((r) => !getValue(r, prop, db.ctx));

  const { drag, over, bind } = useDnd((id, _from, t) => { if (t.day) drop(id, t.day); }, editable);
  function drop(id: string, day: string) {
    const r = db.rows.find((x) => x.id === id);
    if (!r) return;
    const sp = spanOf(r, prop, db);
    const patch = sp ? shiftPatch(r, prop, diffDays(sp[1], day)) : setDayPatch(prop, day);
    if (patch) db.update(r.id, patch);
  }
  const title = mode === "month"
    ? new Date(`${first}T12:00:00Z`).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })
    : `${new Date(`${weekStart}T12:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })} – ${new Date(`${addDays(weekStart, 6)}T12:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
  const step = (dir: number) => {
    if (mode === "week") return setWeekStart(addDays(weekStart, dir * 7));
    const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + dir, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  return (
    <div className="pb-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-base font-semibold">{title}</h3>
        {undated.length > 0 && <MoreDay rows={undated} label={`${undated.length} without a ${prop.name.toLowerCase()} date`} />}
        <div className="flex rounded-lg border border-white/10 p-0.5 text-xs">{(["month", "week"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-md px-2 py-1 capitalize", mode === m ? "bg-white/10 text-foreground" : "text-muted-foreground")}>{m}</button>)}</div>
        <button type="button" className={smallBtn} onClick={() => step(-1)} aria-label="Previous"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" className={smallBtn} onClick={() => { setMonth(today.slice(0, 7)); setWeekStart(addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))); }}>Today</button>
        <button type="button" className={smallBtn} onClick={() => step(1)} aria-label="Next"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="overflow-hidden rounded-xl border border-white/[0.08]">
        <div className="grid grid-cols-7 border-b border-white/[0.08] bg-white/[0.02] text-center text-[11px] text-muted-foreground">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1.5">{d}</div>)}</div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = byDay.get(d) ?? [];
            const inMonth = mode === "week" || d.slice(0, 7) === month;
            const max = mode === "week" ? 20 : 3;
            return (
              <div key={d} data-drop="" data-drop-day={d}
                className={cn("group/day relative border-b border-r border-white/[0.06] p-1 [&:nth-child(7n)]:border-r-0", mode === "week" ? "min-h-[320px]" : "min-h-[76px] sm:min-h-[110px]", !inMonth && "bg-white/[0.015]", drag && over?.day === d && "bg-sky-400/[0.07]")}>
                <div className="mb-1 flex items-center justify-between">
                  <span className={cn("grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs", d === today ? "bg-red-500 font-semibold text-white" : inMonth ? "text-foreground/80" : "text-muted-foreground/50")}>{+d.slice(8) === 1 ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }) : +d.slice(8)}</span>
                  {editable && <button type="button" aria-label={`New task on ${d}`} onClick={() => db.create({ ...filterInit(cfg, db.props, db.ctx.me), ...(setDayPatch(prop, d) ?? {}), title: "" }, { open: "peek" })} className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-white/10 group-hover/day:opacity-100 focus:opacity-100"><Plus className="h-3.5 w-3.5" /></button>}
                </div>
                <div className="space-y-1">
                  {list.slice(0, max).map((r) => <Chiplet key={r.id} r={r} dragProps={bind(r.id, "")} />)}
                  {list.length > max && <MoreDay rows={list} label={`+${list.length - max} more`} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------- timeline ---------- */
const ZOOM = { day: 40, week: 18, month: 6 } as const;
type Zoom = keyof typeof ZOOM;

function Bar({ r, prop, start, dayW, sp, editable }: { r: Row; prop: PropDef; start: string; dayW: number; sp: [string, string]; editable: boolean }) {
  const db = useDb();
  const [delta, setDelta] = useState<{ which: "move" | "start" | "end"; d: number } | null>(null);
  const s = effectiveStatus(r, db.statuses);
  let a = diffDays(start, sp[0]), b = diffDays(start, sp[1]);
  if (delta) { if (delta.which !== "end") a += delta.d; if (delta.which !== "start") b += delta.d; if (a > b) a = b; }
  const down = (which: "move" | "start" | "end") => (e: React.PointerEvent) => {
    if (!editable) return;
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX; let moved = false; let d = 0;
    const move = (ev: PointerEvent) => { d = Math.round((ev.clientX - x0) / dayW); if (Math.abs(ev.clientX - x0) > 3) moved = true; setDelta({ which, d }); };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setDelta(null);
      if (!moved) { db.open(r.id); return; }
      const patch = prop.id === "due" ? shiftPatch(r, prop, d, which) : shiftPatch(r, prop, d);
      if (patch) db.update(r.id, patch);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  return (
    <div onPointerDown={down("move")} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && db.open(r.id)} title={`${r.title} · ${sp[0] === sp[1] ? sp[0] : `${sp[0]} → ${sp[1]}`}`}
      style={{ left: a * dayW + 2, width: Math.max(dayW - 4, (b - a + 1) * dayW - 4) }}
      className={cn("group/bar absolute top-1.5 flex h-7 cursor-grab touch-none items-center overflow-hidden rounded-md border text-xs active:cursor-grabbing", BAR[s.color], s.group === "DONE" && "opacity-60")}>
      {editable && prop.id === "due" && <span onPointerDown={down("start")} className="absolute left-0 top-0 h-full w-2 cursor-ew-resize hover:bg-white/30" />}
      <span className="truncate px-2">{r.title || "Untitled"}</span>
      {editable && <span onPointerDown={down("end")} className="absolute right-0 top-0 h-full w-2 cursor-ew-resize hover:bg-white/30" />}
    </div>
  );
}

export function TimelineView({ view, groups, groupProp, setCfg }: ViewProps) {
  const db = useDb();
  const cfg = view.config;
  const prop = db.props.find((p) => p.id === cfg.dateProp) ?? db.props.find((p) => p.id === "due")!;
  const today = todayKey(db.ctx.tz);
  const [zoom, setZoom] = useState<Zoom>("week");
  const dayW = ZOOM[zoom];
  const span = zoom === "day" ? 42 : zoom === "week" ? 98 : 365;
  const [start, setStart] = useState(() => addDays(today, -(zoom === "day" ? 7 : 14)));
  const days = Array.from({ length: span }, (_, i) => addDays(start, i));
  const editable = db.canEdit && !prop.readonly;
  const months: { label: string; from: number; len: number }[] = [];
  days.forEach((d, i) => { const m = d.slice(0, 7); const last = months[months.length - 1]; if (last && last.label === m) last.len++; else months.push({ label: m, from: i, len: 1 }); });
  const todayIdx = diffDays(start, today);
  const collapsed = (k: string) => cfg.collapsed.includes(k);
  const labelW = "w-[132px] sm:w-[240px]";

  return (
    <div className="pb-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-base font-semibold">{new Date(`${addDays(start, Math.floor(span / 3))}T12:00:00Z`).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</h3>
        <div className="flex rounded-lg border border-white/10 p-0.5 text-xs">{(Object.keys(ZOOM) as Zoom[]).map((z) => <button key={z} type="button" onClick={() => { setZoom(z); setStart(addDays(today, -(z === "day" ? 7 : z === "week" ? 14 : 60))); }} className={cn("rounded-md px-2 py-1 capitalize", zoom === z ? "bg-white/10 text-foreground" : "text-muted-foreground")}>{z}</button>)}</div>
        <button type="button" className={smallBtn} onClick={() => setStart(addDays(start, -Math.round(span / 3)))} aria-label="Earlier"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" className={smallBtn} onClick={() => setStart(addDays(today, -(zoom === "day" ? 7 : zoom === "week" ? 14 : 60)))}>Today</button>
        <button type="button" className={smallBtn} onClick={() => setStart(addDays(start, Math.round(span / 3)))} aria-label="Later"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
        <div style={{ width: `calc(${span * dayW}px + var(--tl-label))` }} className="relative [--tl-label:132px] sm:[--tl-label:240px]">
          <div className="sticky top-0 z-20 flex border-b border-white/[0.08] bg-background">
            <div className={cn("sticky left-0 z-10 shrink-0 border-r border-white/[0.08] bg-background px-3 py-2 text-xs text-muted-foreground", labelW)}>{prop.name}</div>
            <div className="relative" style={{ width: span * dayW }}>
              <div className="flex h-6 text-[11px] text-muted-foreground">{months.map((m) => <div key={m.label} style={{ width: m.len * dayW }} className="truncate border-r border-white/[0.05] px-1.5 pt-1">{new Date(`${m.label}-15T12:00:00Z`).toLocaleDateString("en", { month: "short", year: zoom === "month" ? "2-digit" : undefined, timeZone: "UTC" })}</div>)}</div>
              {zoom !== "month" && <div className="flex h-6 text-[10px] text-muted-foreground">{days.map((d, i) => <div key={d} style={{ width: dayW }} className={cn("shrink-0 text-center", d === today && "font-semibold text-red-300")}>{zoom === "day" || new Date(`${d}T00:00:00Z`).getUTCDay() === 1 ? +d.slice(8) : ""}{i < 0 ? "" : ""}</div>)}</div>}
            </div>
          </div>
          {todayIdx >= 0 && todayIdx < span && <div className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-red-400/70" style={{ left: `calc(var(--tl-label) + ${todayIdx * dayW + dayW / 2}px)` }} />}
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label || "Tasks"}>
              {groupProp && (
                <button type="button" onClick={() => setCfg({ collapsed: collapsed(g.key) ? cfg.collapsed.filter((x) => x !== g.key) : [...cfg.collapsed, g.key] })} className="sticky left-0 flex items-center gap-1.5 px-2 py-1.5">
                  {collapsed(g.key) ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}<Chip color={g.color}>{g.label}</Chip><span className="text-xs text-muted-foreground">{g.rows.length}</span>
                </button>
              )}
              {!collapsed(g.key) && g.rows.map((r) => {
                const sp = spanOf(r, prop, db);
                return (
                  <div key={r.id} className="group/tl flex border-b border-white/[0.05] hover:bg-white/[0.02]">
                    <button type="button" onClick={() => db.open(r.id)} className={cn("sticky left-0 z-10 shrink-0 truncate border-r border-white/[0.08] bg-background px-3 py-2 text-left text-sm hover:underline", labelW)}>{r.title || "Untitled"}</button>
                    <div className="relative h-10" style={{ width: span * dayW }}
                      onClick={(e) => { if (sp || !editable) return; const x = e.clientX - e.currentTarget.getBoundingClientRect().left; const p = setDayPatch(prop, addDays(start, Math.floor(x / dayW))); if (p) db.update(r.id, p); }}>
                      {sp ? <Bar r={r} prop={prop} start={start} dayW={dayW} sp={sp} editable={editable} /> : editable && <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-[11px] text-muted-foreground opacity-0 group-hover/tl:opacity-100">Click a day to schedule</span>}
                    </div>
                  </div>
                );
              })}
              {!collapsed(g.key) && editable && (
                <button type="button" onClick={() => db.create({ ...filterInit(cfg, db.props, db.ctx.me), ...groupInit(g, groupProp, db), ...(setDayPatch(prop, today) ?? {}), title: "" }, { open: "peek" })} className={cn("sticky left-0 flex items-center gap-1.5 px-3 py-2 text-sm text-muted-foreground hover:text-foreground", labelW)}><Plus className="h-4 w-4" />New</button>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
