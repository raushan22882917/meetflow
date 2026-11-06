"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, MoreHorizontal, Plus, Trash2, X } from "lucide-react";
import { addDays, COLORS, dayKey, effectiveStatus, getValue, GROUP_LABEL, GROUPS, patchFor, randomId, type Color, type Option, type PropDef, type Row } from "@/lib/task-db";
import { Initials } from "@/components/ui/app-ui";
import { cn } from "@/lib/utils";
import { Chip, DOT, fieldCls, MenuItem, MenuSep, Popover } from "./ui";
import { useDb, type Member } from "./store";

/* ---------- formatting ---------- */
const fmtDay = (day: string, withYear = false) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
export function fmtDate(iso: string | null, hasTime: boolean, tz: string): string {
  if (!iso) return "";
  const day = dayKey(iso, tz, hasTime);
  const thisYear = new Date().getUTCFullYear() === +day.slice(0, 4);
  let s = fmtDay(day, !thisYear);
  if (hasTime) s += ` ${new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", timeZone: tz })}`;
  return s;
}
export function relDay(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return "";
}
export const todayKey = (tz: string) => dayKey(new Date().toISOString(), tz, true);

export function isOverdue(r: Row, tz: string, statuses: ReturnType<typeof useDb>["statuses"]) {
  if (!r.due || effectiveStatus(r, statuses).group === "DONE") return false;
  return dayKey(r.due, tz, r.dueHasTime) < todayKey(tz);
}

export function Person({ id, members, fallback, compact }: { id: string; members: Member[]; fallback?: string | null; compact?: boolean }) {
  const name = members.find((m) => m.id === id)?.name ?? fallback ?? "Former member";
  return <span className="inline-flex min-w-0 items-center gap-1.5" title={name}><Initials name={name} className="h-5 w-5 text-[9px]" />{!compact && <span className="truncate text-sm">{name}</span>}</span>;
}

/* ---------- read-only value ---------- */
export function Value({ row, prop, size = "md" }: { row: Row; prop: PropDef; size?: "sm" | "md" }) {
  const db = useDb();
  const v = getValue(row, prop, db.ctx);
  const tz = db.ctx.tz;
  switch (prop.type) {
    case "title": return <span className={cn("font-medium", !row.title && "text-muted-foreground")}>{row.title || "Untitled"}</span>;
    case "status": { const s = effectiveStatus(row, db.statuses); return <Chip color={s.color} dot>{s.name}</Chip>; }
    case "select": {
      if (v === null || v === undefined || v === "") return null;
      const o = prop.options?.find((x) => x.id === v);
      return <Chip color={o?.color ?? "gray"}>{o?.name ?? String(v)}</Chip>;
    }
    case "multi_select": {
      const ids = (v as string[] | null) ?? [];
      if (!ids.length) return null;
      return <span className="flex min-w-0 flex-wrap gap-1">{ids.map((id) => { const o = prop.options?.find((x) => x.id === id); return o ? <Chip key={id} color={o.color}>{o.name}</Chip> : null; })}</span>;
    }
    case "person": case "created_by": case "updated_by": {
      const ids = (Array.isArray(v) ? v : v ? [v] : []) as string[];
      if (!ids.length) return prop.id === "assignees" && row.ownerName ? <span className="text-sm text-muted-foreground">{row.ownerName}?</span> : null;
      if (ids.length === 1) return <Person id={ids[0]} members={db.members} fallback={prop.id === "assignees" ? row.ownerName : null} />;
      return <span className="flex items-center -space-x-1.5">{ids.slice(0, 4).map((id) => <Person key={id} id={id} members={db.members} compact />)}{ids.length > 4 && <span className="pl-2.5 text-xs text-muted-foreground">+{ids.length - 4}</span>}</span>;
    }
    case "date": case "created_time": case "updated_time": {
      if (!v) return null;
      if (prop.id === "due") {
        const over = isOverdue(row, tz, db.statuses);
        const day = dayKey(row.due!, tz, row.dueHasTime);
        const rel = relDay(day, todayKey(tz));
        const start = row.startAt ? `${fmtDate(row.startAt, false, tz)} → ` : "";
        return <span className={cn("whitespace-nowrap text-sm", over ? "text-red-300" : "text-foreground/90")}>{start}{rel && !row.dueHasTime && !start ? rel : fmtDate(row.due, row.dueHasTime, tz)}</span>;
      }
      const s = String(v);
      return <span className="whitespace-nowrap text-sm text-foreground/90">{prop.type === "date" ? fmtDate(s, s.length > 10, tz) : fmtDate(s, true, tz)}</span>;
    }
    case "checkbox": return <span className={cn("grid h-4 w-4 place-items-center rounded border", v ? "border-brand bg-brand text-brand-foreground" : "border-white/25")}>{!!v && <Check className="h-3 w-3" />}</span>;
    case "url": return v ? <a href={String(v)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="truncate text-sm text-sky-300 underline-offset-2 hover:underline">{String(v).replace(/^https?:\/\//, "")}</a> : null;
    case "number": return v === null || v === undefined ? null : <span className="tabular-nums text-sm">{Number(v).toLocaleString()}</span>;
    case "text": return v ? <span className={cn("text-sm", size === "sm" && "line-clamp-2")}>{String(v)}</span> : null;
  }
  return null;
}

/* ---------- editors ---------- */
type EditorProps = { row: Row; prop: PropDef; close: () => void };

export function Editor(p: EditorProps) {
  switch (p.prop.type) {
    case "title": case "text": case "url": case "number": return <TextEditor {...p} />;
    case "status": return <StatusEditor {...p} />;
    case "select": case "multi_select": return <OptionsEditor {...p} />;
    case "person": return <PersonEditor {...p} />;
    case "date": return <DateEditor {...p} />;
  }
  return null;
}

function TextEditor({ row, prop, close }: EditorProps) {
  const db = useDb();
  const v = getValue(row, prop, db.ctx);
  const [text, setText] = useState(v === null || v === undefined ? "" : String(v));
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current; if (el) { el.focus(); el.select(); } }, []);
  const commit = () => {
    const val = prop.type === "number" ? (text.trim() === "" ? null : Number(text)) : text.trim() || null;
    if (prop.type === "number" && val !== null && !Number.isFinite(val)) return close();
    if (String(val ?? "") !== String(v ?? "")) db.update(row.id, patchFor(prop, val));
    close();
  };
  return (
    <textarea ref={ref} value={text} rows={prop.type === "text" ? 3 : 1} inputMode={prop.type === "number" ? "decimal" : undefined}
      onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commit(); } if (e.key === "Escape") { e.preventDefault(); close(); } }}
      className="block w-full resize-none rounded-md bg-transparent px-2 py-1.5 text-sm outline-none" aria-label={prop.name} />
  );
}

function OptionEditMenu({ option, onChange, onDelete }: { option: Option; onChange: (o: Option) => void; onDelete: () => void }) {
  const [name, setName] = useState(option.name);
  return (
    <div className="p-1">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== option.name && onChange({ ...option, name: name.trim() })} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()} className={fieldCls} aria-label="Option name" />
      <MenuItem icon={Trash2} danger onClick={onDelete}>Delete</MenuItem>
      <MenuSep />
      <div className="px-2 pb-1 text-[11px] text-muted-foreground">Colour</div>
      {COLORS.map((c) => (
        <MenuItem key={c} onClick={() => onChange({ ...option, name: name.trim() || option.name, color: c })} hint={option.color === c ? <Check className="h-3.5 w-3.5" /> : undefined}>
          <span className="flex items-center gap-2"><span className={cn("h-3.5 w-3.5 rounded", DOT[c])} />{c[0].toUpperCase() + c.slice(1)}</span>
        </MenuItem>
      ))}
    </div>
  );
}

function OptionRow({ o, selected, onPick, editable, onEdit, onDelete, active }: { o: Option; selected: boolean; onPick: () => void; editable: boolean; onEdit: (o: Option) => void; onDelete: () => void; active?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("group flex items-center rounded-md hover:bg-white/[0.06]", active && "bg-white/[0.06]")}>
      <button type="button" onClick={onPick} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left">
        <Chip color={o.color}>{o.name}</Chip>
        {selected && <Check className="ml-auto h-3.5 w-3.5 text-muted-foreground" />}
      </button>
      {editable && <button ref={ref} type="button" onClick={() => setOpen(true)} aria-label={`Edit ${o.name}`} className="mr-1 rounded p-1 text-muted-foreground opacity-0 hover:bg-white/10 group-hover:opacity-100 focus:opacity-100"><MoreHorizontal className="h-3.5 w-3.5" /></button>}
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={220}><OptionEditMenu option={o} onChange={(n) => onEdit(n)} onDelete={() => { setOpen(false); onDelete(); }} /></Popover>
    </div>
  );
}

/** Select / multi-select (tags, priority, project, meeting, custom). Type to search; Enter picks or creates. */
export function OptionsEditor({ row, prop, close, value: forced, onPick: forcedPick }: EditorProps & { value?: string[]; onPick?: (ids: string[]) => void }) {
  const db = useDb();
  const multi = prop.type === "multi_select";
  const raw = forced ?? getValue(row, prop, db.ctx);
  const cur = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const options = prop.options ?? [];
  const list = options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()));
  const editable = prop.id === "tags" || !prop.builtin;
  const canCreate = (editable || prop.id === "project") && q.trim() && !options.some((o) => o.name.toLowerCase() === q.trim().toLowerCase());
  const set = (ids: string[]) => { if (forcedPick) forcedPick(ids); else db.update(row.id, patchFor(prop, multi ? ids : ids[0] ?? null)); };
  const pick = (id: string) => {
    if (multi) set(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
    else { set(cur[0] === id ? [] : [id]); close(); }
    setQ("");
  };
  const create = async () => {
    const o = await db.addOption(prop, q.trim());
    if (o) { if (multi) set([...cur, o.id]); else { set([o.id]); close(); } }
    setQ("");
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.07] p-1.5">
        {cur.map((id) => { const o = options.find((x) => x.id === id); return o ? <Chip key={id} color={o.color} className="pr-0.5">{o.name}<button type="button" aria-label={`Remove ${o.name}`} onClick={() => pick(id)} className="ml-1 rounded hover:bg-white/10"><X className="h-3 w-3" /></button></Chip> : null; })}
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} placeholder={cur.length ? "" : canCreate || editable ? "Search or create…" : "Search…"} aria-label="Search options"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - (canCreate ? 0 : 1))); }
            if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
            if (e.key === "Enter") { e.preventDefault(); if (list[hi]) pick(list[hi].id); else if (canCreate) create(); }
            if (e.key === "Backspace" && !q && cur.length && multi) set(cur.slice(0, -1));
          }}
          className="h-7 min-w-[80px] flex-1 bg-transparent px-1 text-sm outline-none" />
      </div>
      <div className="max-h-72 overflow-auto py-1">
        {!q && <div className="px-2 pb-1 pt-0.5 text-[11px] text-muted-foreground">{multi ? "Select options" : "Select an option"}{editable ? " or create one" : ""}</div>}
        {list.map((o, i) => <OptionRow key={o.id} o={o} active={i === hi} selected={cur.includes(o.id)} onPick={() => pick(o.id)} editable={editable}
          onEdit={(n) => db.saveOptions(prop, options.map((x) => (x.id === n.id ? n : x)))}
          onDelete={() => { if (confirm(`Delete the option “${o.name}”? Tasks using it lose it.`)) db.saveOptions(prop, options.filter((x) => x.id !== o.id)); }} />)}
        {canCreate && <button type="button" onClick={create} className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/[0.06]", hi >= list.length && "bg-white/[0.06]")}><Plus className="h-3.5 w-3.5 text-muted-foreground" />Create <Chip>{q.trim()}</Chip></button>}
        {!list.length && !canCreate && <div className="px-2 py-2 text-xs text-muted-foreground">No options</div>}
      </div>
    </div>
  );
}

/** Status options grouped like Notion: To-do, In progress, Complete. */
export function StatusEditor({ row, close, onPick }: EditorProps & { onPick?: (id: string) => void }) {
  const db = useDb();
  const cur = effectiveStatus(row, db.statuses).id;
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [name, setName] = useState("");
  const pick = (id: string) => { if (onPick) onPick(id); else db.update(row.id, { statusKey: id }); close(); };
  const add = async (group: (typeof GROUPS)[number]) => {
    if (!name.trim()) return setAdding(null);
    const o = { id: randomId("s"), name: name.trim(), color: (group === "DONE" ? "green" : group === "IN_PROGRESS" ? "blue" : "gray") as Color, group };
    if (await db.saveStatuses([...db.statuses, o])) { setName(""); setAdding(null); }
  };
  return (
    <div>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label="Search statuses" className="m-1 h-7 w-[calc(100%-0.5rem)] rounded-md bg-white/[0.04] px-2 text-sm outline-none"
        onKeyDown={(e) => { if (e.key === "Enter") { const m = db.statuses.find((s) => s.name.toLowerCase().includes(q.toLowerCase())); if (m) pick(m.id); } }} />
      {GROUPS.map((g) => {
        const opts = db.statuses.filter((s) => s.group === g && s.name.toLowerCase().includes(q.toLowerCase()));
        return (
          <div key={g} className="py-0.5">
            <div className="group flex items-center justify-between px-2 pb-0.5 pt-1.5 text-[11px] text-muted-foreground">{GROUP_LABEL[g]}
              {db.canEdit && <button type="button" onClick={() => setAdding(g)} aria-label={`Add a ${GROUP_LABEL[g]} status`} className="rounded p-0.5 opacity-0 hover:bg-white/10 group-hover:opacity-100 focus:opacity-100"><Plus className="h-3 w-3" /></button>}
            </div>
            {opts.map((o) => <OptionRow key={o.id} o={o} selected={o.id === cur} onPick={() => pick(o.id)} editable={db.canEdit}
              onEdit={(n) => db.saveStatuses(db.statuses.map((x) => (x.id === n.id ? { ...x, name: n.name, color: n.color } : x)))}
              onDelete={() => { if (db.statuses.filter((s) => s.group === g).length < 2) return alert("Each group needs at least one status."); if (confirm(`Delete the status “${o.name}”? Its tasks move to the group's first status.`)) db.saveStatuses(db.statuses.filter((x) => x.id !== o.id)); }} />)}
            {adding === g && <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={() => add(g)} onKeyDown={(e) => { if (e.key === "Enter") add(g); if (e.key === "Escape") setAdding(null); }} placeholder="Status name" className={cn(fieldCls, "mx-1 my-1 w-[calc(100%-0.5rem)]")} />}
          </div>
        );
      })}
    </div>
  );
}

export function PersonEditor({ row, prop, close, value: forced, onPick }: EditorProps & { value?: string[]; onPick?: (ids: string[]) => void }) {
  const db = useDb();
  const raw = forced ?? getValue(row, prop, db.ctx);
  const cur = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
  const [q, setQ] = useState("");
  const list = db.members.filter((m) => `${m.name} ${m.email ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const set = (ids: string[]) => (onPick ? onPick(ids) : db.update(row.id, patchFor(prop, ids)));
  const toggle = (id: string) => set(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.07] p-1.5">
        {cur.map((id) => <span key={id} className="inline-flex items-center gap-1 rounded-md bg-white/[0.06] py-0.5 pl-1 pr-0.5"><Person id={id} members={db.members} /><button type="button" aria-label="Remove" onClick={() => toggle(id)} className="rounded hover:bg-white/10"><X className="h-3 w-3" /></button></span>)}
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={cur.length ? "" : "Search for a person…"} aria-label="Search people" className="h-7 min-w-[80px] flex-1 bg-transparent px-1 text-sm outline-none"
          onKeyDown={(e) => { if (e.key === "Enter" && list[0]) { toggle(list[0].id); setQ(""); } if (e.key === "Backspace" && !q && cur.length) set(cur.slice(0, -1)); }} />
      </div>
      <div className="max-h-72 overflow-auto py-1">
        {list.map((m) => (
          <button key={m.id} type="button" onClick={() => { toggle(m.id); setQ(""); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/[0.06]">
            <Person id={m.id} members={db.members} />{m.id === db.ctx.me && <span className="text-xs text-muted-foreground">(you)</span>}
            {cur.includes(m.id) && <Check className="ml-auto h-3.5 w-3.5 text-muted-foreground" />}
          </button>
        ))}
        {!list.length && <div className="px-2 py-2 text-xs text-muted-foreground">No one matches</div>}
        {cur.length > 0 && <><MenuSep /><MenuItem onClick={() => { set([]); close(); }}>Clear</MenuItem></>}
      </div>
    </div>
  );
}

const toLocalInput = (iso: string, tz: string) => {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { day: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
};
/** ISO for a wall-clock day+time in a time zone. */
export function zonedIso(day: string, time: string, tz: string): string {
  const guess = new Date(`${day}T${time}:00Z`);
  const local = toLocalInput(guess.toISOString(), tz);
  const diff = Date.parse(`${local.day}T${local.time}:00Z`) - guess.getTime();
  return new Date(guess.getTime() - diff).toISOString();
}

export function DateEditor({ row, prop, close }: EditorProps) {
  const db = useDb();
  const tz = db.ctx.tz;
  const isDue = prop.id === "due";
  const raw = getValue(row, prop, db.ctx) as string | null;
  const hasTime0 = isDue ? row.dueHasTime : !!raw && raw.length > 10;
  const init = raw ? (hasTime0 ? toLocalInput(raw, tz) : { day: raw.slice(0, 10), time: "09:00" }) : { day: "", time: "09:00" };
  const [day, setDay] = useState(init.day);
  const [time, setTime] = useState(init.time);
  const [withTime, setWithTime] = useState(hasTime0);
  const [range, setRange] = useState(isDue && !!row.startAt);
  const [start, setStart] = useState(row.startAt ? row.startAt.slice(0, 10) : "");
  const today = todayKey(tz);
  const save = (d = day, t = time, wt = withTime, rg = range, st = start) => {
    const v = d ? (wt ? zonedIso(d, t, tz) : d) : null;
    if (isDue) db.update(row.id, { due: v, startAt: rg && d && st ? (st > d ? d : st) : null });
    else db.update(row.id, patchFor(prop, v));
  };
  const quick = (d: string) => { setDay(d); save(d); };
  return (
    <div className="space-y-2 p-2">
      {isDue && range && <label className="block text-xs text-muted-foreground">Start<input type="date" value={start} max={day || undefined} onChange={(e) => { setStart(e.target.value); save(day, time, withTime, true, e.target.value); }} className={cn(fieldCls, "mt-1")} /></label>}
      <label className="block text-xs text-muted-foreground">{isDue && range ? "End" : "Date"}
        <input autoFocus type="date" value={day} onChange={(e) => { setDay(e.target.value); save(e.target.value); }} className={cn(fieldCls, "mt-1")} />
      </label>
      {withTime && <input type="time" value={time} onChange={(e) => { setTime(e.target.value); save(day, e.target.value); }} className={fieldCls} aria-label="Time" />}
      <div className="flex flex-wrap gap-1">
        {[["Today", today], ["Tomorrow", addDays(today, 1)], ["Next week", addDays(today, 7)]].map(([l, d]) => <button key={l} type="button" onClick={() => quick(d)} className="rounded-md bg-white/[0.05] px-2 py-1 text-xs hover:bg-white/10">{l}</button>)}
      </div>
      <div className="space-y-1 border-t border-white/[0.07] pt-2 text-sm">
        {isDue && <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-1 hover:bg-white/[0.04]">End date<input type="checkbox" checked={range} onChange={(e) => { setRange(e.target.checked); const st = e.target.checked ? start || day : ""; setStart(st); save(day, time, withTime, e.target.checked, st); }} className="accent-[hsl(var(--brand))]" /></label>}
        <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-1 hover:bg-white/[0.04]">Include time<input type="checkbox" checked={withTime} onChange={(e) => { setWithTime(e.target.checked); if (day) save(day, time, e.target.checked); }} className="accent-[hsl(var(--brand))]" /></label>
        <span className="block px-1 text-[11px] text-muted-foreground">Times are in {tz.replace(/_/g, " ")}</span>
      </div>
      {raw && <button type="button" onClick={() => { setDay(""); db.update(row.id, isDue ? { due: null } : patchFor(prop, null)); close(); }} className="w-full rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-white/[0.06]">Clear</button>}
    </div>
  );
}

/* ---------- interactive cell ---------- */
const EDITOR_WIDTH: Partial<Record<PropDef["type"], number | "anchor">> = { title: "anchor", text: 320, url: "anchor", number: "anchor", date: 260, person: 280, status: 240, select: 260, multi_select: 280 };

/** A property value you can click to edit. Used in tables, cards and the task page. */
export function Cell({ row, prop, className, placeholder, cellId, onNav, wrap }: { row: Row; prop: PropDef; className?: string; placeholder?: string; cellId?: string; onNav?: (e: React.KeyboardEvent) => void; wrap?: boolean }) {
  const db = useDb();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const editable = db.canEdit && !prop.readonly;
  const toggle = () => { if (prop.type === "checkbox") db.update(row.id, patchFor(prop, !getValue(row, prop, db.ctx))); else setOpen(true); };
  const content = <Value row={row} prop={prop} />;
  const done = () => { setOpen(false); if (cellId) requestAnimationFrame(() => ref.current?.focus()); };
  return (
    <>
      <div ref={ref} role={editable ? "button" : undefined} tabIndex={cellId ? -1 : editable ? 0 : undefined} data-cell={cellId}
        onClick={(e) => { if (!editable) return; e.stopPropagation(); toggle(); }}
        onKeyDown={(e) => {
          if (open) return;
          if (editable && (e.key === "Enter" || (e.key === " " && prop.type === "checkbox"))) { e.preventDefault(); toggle(); return; }
          if (editable && e.key === "Backspace" && prop.type !== "title" && prop.type !== "checkbox" && prop.type !== "status") { e.preventDefault(); db.update(row.id, prop.id === "due" ? { due: null } : patchFor(prop, prop.type === "multi_select" || prop.type === "person" ? [] : null)); return; }
          onNav?.(e);
        }}
        className={cn("flex min-h-[28px] min-w-0 items-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/60", !wrap && "overflow-hidden whitespace-nowrap", editable && "cursor-pointer", className)}>
        {content ?? <span className="text-sm text-muted-foreground/50">{placeholder ?? ""}</span>}
      </div>
      {editable && prop.type !== "checkbox" && (
        <Popover anchor={ref} open={open} onClose={done} width={EDITOR_WIDTH[prop.type] ?? 260} className={prop.type === "title" || prop.type === "text" || prop.type === "url" || prop.type === "number" ? "p-0" : undefined}>
          <Editor row={row} prop={prop} close={done} />
        </Popover>
      )}
    </>
  );
}

export function OpenButton({ id, className }: { id: string; className?: string }) {
  const db = useDb();
  return <button type="button" onClick={(e) => { e.stopPropagation(); db.open(id); }} className={cn("inline-flex items-center gap-1 rounded-md border border-white/10 bg-card px-1.5 py-0.5 text-[11px] text-muted-foreground shadow hover:text-foreground", className)}><ExternalLink className="h-3 w-3" />Open</button>;
}
