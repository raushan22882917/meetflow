/**
 * The task database (Notion-style): property definitions, saved-view config, and the pure logic that
 * filters, sorts and groups task rows. Shared by the browser (all view logic runs client-side) and the API
 * (validation). No database access here, so it is easy to test.
 */
import { z } from "zod";

export const GROUPS = ["TODO", "IN_PROGRESS", "DONE"] as const;
export type StatusGroup = (typeof GROUPS)[number];
export const GROUP_LABEL: Record<StatusGroup, string> = { TODO: "To-do", IN_PROGRESS: "In progress", DONE: "Complete" };

export const COLORS = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"] as const;
export type Color = (typeof COLORS)[number];
export type Option = { id: string; name: string; color: Color };
export type StatusOption = Option & { group: StatusGroup };

export const PROP_TYPES = ["text", "number", "select", "multi_select", "date", "person", "checkbox", "url"] as const;
export type CustomType = (typeof PROP_TYPES)[number];
export type PropType = "title" | "status" | CustomType | "created_time" | "updated_time" | "created_by" | "updated_by";
export const TYPE_LABEL: Record<CustomType, string> = { text: "Text", number: "Number", select: "Select", multi_select: "Multi-select", date: "Date", person: "Person", checkbox: "Checkbox", url: "URL" };

export type PropDef = { id: string; name: string; type: PropType; options?: Option[]; builtin?: boolean; readonly?: boolean; multi?: boolean };

export type ChecklistItem = { id: string; text: string; done: boolean };
/** One task as the browser sees it. Dates are ISO strings. */
export type Row = {
  id: string; title: string;
  status: string; statusKey: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  ownerId: string | null; ownerName: string | null; assigneeIds: string[];
  due: string | null; startAt: string | null; dueHasTime: boolean;
  tags: string[]; project: string | null; meetingId: string | null; meetingTitle: string | null;
  recurrence: string | null; props: Record<string, unknown>;
  parentId: string | null; sortOrder: number;
  createdAt: string; updatedAt: string; createdById: string | null; updatedById: string | null;
  checklist: ChecklistItem[]; link: { provider: string; url: string | null } | null;
  description: string | null; sourceQuote: string | null; hasBody: boolean; comments: number;
};

export const DEFAULT_STATUSES: StatusOption[] = [
  { id: "TODO", name: "To do", color: "gray", group: "TODO" },
  { id: "IN_PROGRESS", name: "In progress", color: "blue", group: "IN_PROGRESS" },
  { id: "DONE", name: "Done", color: "green", group: "DONE" },
];
export const PRIORITY_OPTIONS: Option[] = [
  { id: "HIGH", name: "High", color: "red" },
  { id: "MEDIUM", name: "Medium", color: "yellow" },
  { id: "LOW", name: "Low", color: "gray" },
];
export const RECURRENCE_OPTIONS: Option[] = [
  { id: "daily", name: "Daily", color: "blue" },
  { id: "weekly", name: "Weekly", color: "purple" },
  { id: "monthly", name: "Monthly", color: "pink" },
];

/** Zod shapes for stored JSON (statuses, options, view config). */
const color = z.enum(COLORS).catch("gray");
export const optionSchema = z.object({ id: z.string().min(1).max(60), name: z.string().trim().min(1).max(100), color });
export const statusOptionSchema = optionSchema.extend({ group: z.enum(GROUPS) });
export const statusesSchema = z.array(statusOptionSchema).max(50);

/** A workspace's status options, always with at least one option per group. */
export function normalizeStatuses(raw: unknown): StatusOption[] {
  const parsed = statusesSchema.safeParse(raw);
  const list = parsed.success && parsed.data.length ? parsed.data : DEFAULT_STATUSES;
  const out = [...list];
  for (const d of DEFAULT_STATUSES) if (!out.some((o) => o.group === d.group)) out.push(d);
  return out;
}
export function normalizeOptions(raw: unknown): Option[] {
  const p = z.array(optionSchema).max(200).safeParse(raw);
  return p.success ? p.data : [];
}

/** The status option a task shows: its statusKey when that option still exists in the task's group, else the group's first option. */
export function effectiveStatus(row: Pick<Row, "status" | "statusKey">, statuses: StatusOption[]): StatusOption {
  const group = (GROUPS as readonly string[]).includes(row.status) ? (row.status as StatusGroup) : "TODO";
  const keyed = row.statusKey ? statuses.find((s) => s.id === row.statusKey) : undefined;
  if (keyed && keyed.group === group) return keyed;
  return statuses.find((s) => s.id === group) ?? statuses.find((s) => s.group === group) ?? DEFAULT_STATUSES.find((s) => s.group === group)!;
}

/** Everything a task row can show. Custom properties use the id `c:<TaskProperty id>`. */
export function builtinProps(o: { statuses: StatusOption[]; tags: Option[]; projects: Option[]; meetings: Option[] }): PropDef[] {
  return [
    { id: "title", name: "Name", type: "title", builtin: true },
    { id: "status", name: "Status", type: "status", options: [...o.statuses].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group)), builtin: true },
    { id: "assignees", name: "Assignee", type: "person", builtin: true, multi: true },
    { id: "due", name: "Due", type: "date", builtin: true },
    { id: "priority", name: "Priority", type: "select", options: PRIORITY_OPTIONS, builtin: true },
    { id: "tags", name: "Tags", type: "multi_select", options: o.tags, builtin: true },
    { id: "project", name: "Project", type: "select", options: o.projects, builtin: true },
    { id: "meeting", name: "Meeting", type: "select", options: o.meetings, builtin: true },
    { id: "recurrence", name: "Repeats", type: "select", options: RECURRENCE_OPTIONS, builtin: true },
    { id: "createdAt", name: "Created", type: "created_time", builtin: true, readonly: true },
    { id: "updatedAt", name: "Last edited", type: "updated_time", builtin: true, readonly: true },
    { id: "createdBy", name: "Created by", type: "created_by", builtin: true, readonly: true },
    { id: "updatedBy", name: "Last edited by", type: "updated_by", builtin: true, readonly: true },
  ];
}
export const customPropId = (id: string) => `c:${id}`;

/* ---------- reading values ---------- */
export type Ctx = { statuses: StatusOption[]; me: string; tz: string; now?: Date; members?: { id: string; name: string }[] };

export function assigneesOf(r: Pick<Row, "ownerId" | "assigneeIds">): string[] {
  const out = r.ownerId ? [r.ownerId] : [];
  for (const id of r.assigneeIds) if (!out.includes(id)) out.push(id);
  return out;
}

/** The raw value of one property: string | string[] | number | boolean | null. */
export function getValue(r: Row, p: PropDef, ctx: Pick<Ctx, "statuses">): unknown {
  switch (p.id) {
    case "title": return r.title;
    case "status": return effectiveStatus(r, ctx.statuses).id;
    case "assignees": return assigneesOf(r);
    case "due": return r.due;
    case "priority": return r.priority;
    case "tags": return r.tags;
    case "project": return r.project;
    case "meeting": return r.meetingId;
    case "recurrence": return r.recurrence;
    case "createdAt": return r.createdAt;
    case "updatedAt": return r.updatedAt;
    case "createdBy": return r.createdById;
    case "updatedBy": return r.updatedById;
  }
  const v = r.props[p.id.replace(/^c:/, "")];
  return v === undefined ? null : v;
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const DAY = 86400_000;

/** Day (YYYY-MM-DD) a date value falls on. Date-only tasks are stored at 17:00 UTC, so their UTC date is the day. */
export function dayKey(iso: string, tz: string, hasTime = true): string {
  if (!hasTime || /^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  } catch { return iso.slice(0, 10); }
}
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/* ---------- filters ---------- */
export type Cond =
  | "contains" | "not_contains" | "is" | "is_not" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty"
  | "eq" | "neq" | "gt" | "lt" | "gte" | "lte"
  | "before" | "after" | "on_or_before" | "on_or_after" | "within";
export type Rule = { kind: "rule"; id: string; prop: string; cond: Cond; value?: unknown };
export type FilterGroup = { kind: "group"; id: string; op: "and" | "or"; rules: (Rule | FilterGroup)[] };
export const WITHIN = ["today", "tomorrow", "yesterday", "overdue", "past_week", "next_week", "this_week", "past_month", "next_month", "this_month"] as const;
export const WITHIN_LABEL: Record<(typeof WITHIN)[number], string> = { today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday", overdue: "Overdue", past_week: "Past week", next_week: "Next week", this_week: "This week", past_month: "Past month", next_month: "Next month", this_month: "This month" };

export type Kind = "text" | "number" | "select" | "multi" | "date" | "checkbox";
export function kindOf(p: PropDef): Kind {
  switch (p.type) {
    case "title": case "text": case "url": return "text";
    case "number": return "number";
    case "status": case "select": case "created_by": case "updated_by": return "select";
    case "multi_select": return "multi";
    case "person": return p.multi === false ? "select" : "multi";
    case "date": case "created_time": case "updated_time": return "date";
    case "checkbox": return "checkbox";
  }
}
export const CONDS: Record<Kind, Cond[]> = {
  text: ["contains", "not_contains", "is", "is_not", "starts_with", "ends_with", "is_empty", "is_not_empty"],
  number: ["eq", "neq", "gt", "lt", "gte", "lte", "is_empty", "is_not_empty"],
  select: ["is", "is_not", "is_empty", "is_not_empty"],
  multi: ["contains", "not_contains", "is_empty", "is_not_empty"],
  date: ["is", "before", "after", "on_or_before", "on_or_after", "within", "is_empty", "is_not_empty"],
  checkbox: ["is"],
};
export const COND_LABEL: Record<Cond, string> = {
  contains: "contains", not_contains: "does not contain", is: "is", is_not: "is not", starts_with: "starts with", ends_with: "ends with",
  is_empty: "is empty", is_not_empty: "is not empty", eq: "=", neq: "≠", gt: ">", lt: "<", gte: "≥", lte: "≤",
  before: "is before", after: "is after", on_or_before: "is on or before", on_or_after: "is on or after", within: "is within",
};
export const needsValue = (c: Cond) => c !== "is_empty" && c !== "is_not_empty";

/** Monday-start week of `day`. */
function weekOf(day: string): [string, string] {
  const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDays(day, -dow);
  return [start, addDays(start, 6)];
}
/** Inclusive [from, to] day window for a relative date. */
export function withinRange(w: string, today: string): [string, string] | null {
  switch (w) {
    case "today": return [today, today];
    case "tomorrow": return [addDays(today, 1), addDays(today, 1)];
    case "yesterday": return [addDays(today, -1), addDays(today, -1)];
    case "overdue": return ["0000-01-01", addDays(today, -1)];
    case "past_week": return [addDays(today, -7), today];
    case "next_week": return [today, addDays(today, 7)];
    case "this_week": return weekOf(today);
    case "past_month": return [addDays(today, -30), today];
    case "next_month": return [today, addDays(today, 30)];
    case "this_month": { const s = `${today.slice(0, 8)}01`; const e = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).toISOString().slice(0, 10); return [s, e]; }
  }
  return null;
}

/** Does a row pass one rule? Incomplete rules (no value yet) pass, like Notion. */
export function matchRule(r: Row, rule: Rule, props: PropDef[], ctx: Ctx): boolean {
  const p = props.find((x) => x.id === rule.prop);
  if (!p) return true;
  const kind = kindOf(p);
  const v = getValue(r, p, ctx);
  if (rule.cond === "is_empty") return kind === "checkbox" ? !v : isEmpty(v);
  if (rule.cond === "is_not_empty") return kind === "checkbox" ? !!v : !isEmpty(v);
  let want = rule.value;
  if (want === undefined || want === null || want === "" || (Array.isArray(want) && !want.length)) return kind === "checkbox" ? !v : true;
  const meSub = (x: unknown) => (x === "__me__" ? ctx.me : x);
  if (Array.isArray(want)) want = want.map(meSub); else want = meSub(want);
  switch (kind) {
    case "text": {
      const s = String(v ?? "").toLowerCase(), w = String(want).toLowerCase();
      if (rule.cond === "contains") return s.includes(w);
      if (rule.cond === "not_contains") return !s.includes(w);
      if (rule.cond === "is") return s === w;
      if (rule.cond === "is_not") return s !== w;
      if (rule.cond === "starts_with") return s.startsWith(w);
      if (rule.cond === "ends_with") return s.endsWith(w);
      return true;
    }
    case "number": {
      if (isEmpty(v)) return rule.cond === "neq";
      const n = Number(v), w = Number(want);
      return { eq: n === w, neq: n !== w, gt: n > w, lt: n < w, gte: n >= w, lte: n <= w }[rule.cond as "eq"] ?? true;
    }
    case "select": {
      const ws = (Array.isArray(want) ? want : [want]).map(String);
      const hit = v !== null && v !== undefined && ws.includes(String(v));
      return rule.cond === "is_not" ? !hit : hit;
    }
    case "multi": {
      const ws = (Array.isArray(want) ? want : [want]).map(String);
      const have = (Array.isArray(v) ? v : v ? [v] : []).map(String);
      const hit = ws.some((w) => have.includes(w));
      return rule.cond === "not_contains" ? !hit : hit;
    }
    case "checkbox": return !!v === (want === true || want === "true");
    case "date": {
      if (isEmpty(v)) return false;
      const hasTime = p.id === "due" ? r.dueHasTime : p.type !== "date";
      const d = dayKey(String(v), ctx.tz, hasTime);
      const today = dayKey((ctx.now ?? new Date()).toISOString(), ctx.tz, true);
      if (rule.cond === "within") {
        const rg = withinRange(String(want), today);
        if (!rg) return true;
        if (want === "overdue" && p.id === "due" && effectiveStatus(r, ctx.statuses).group === "DONE") return false;
        return d >= rg[0] && d <= rg[1];
      }
      const w = String(want) === "today" ? today : String(want).slice(0, 10);
      return { is: d === w, before: d < w, after: d > w, on_or_before: d <= w, on_or_after: d >= w }[rule.cond as "is"] ?? true;
    }
  }
}

export function matchFilter(r: Row, g: FilterGroup | null | undefined, props: PropDef[], ctx: Ctx): boolean {
  if (!g || !g.rules.length) return true;
  const test = (x: Rule | FilterGroup) => (x.kind === "group" ? matchFilter(r, x, props, ctx) : matchRule(r, x, props, ctx));
  return g.op === "or" ? g.rules.some(test) : g.rules.every(test);
}
export const countRules = (g: FilterGroup | null | undefined): number => (g ? g.rules.reduce((n, x) => n + (x.kind === "group" ? countRules(x) : 1), 0) : 0);

/** Quick search across title, description, assignee names, tags and text properties. */
export function searchRows(rows: Row[], q: string, props: PropDef[], ctx: Ctx): Row[] {
  const s = q.trim().toLowerCase();
  if (!s) return rows;
  const name = (id: string) => ctx.members?.find((m) => m.id === id)?.name ?? "";
  return rows.filter((r) => {
    const hay = [r.title, r.description ?? "", r.ownerName ?? "", r.project ?? "", r.meetingTitle ?? "", ...assigneesOf(r).map(name)];
    for (const p of props) {
      if (p.id === "tags" || p.type === "multi_select" || p.type === "select") {
        const v = getValue(r, p, ctx);
        for (const id of Array.isArray(v) ? v : v ? [v] : []) hay.push(p.options?.find((o) => o.id === id)?.name ?? String(id));
      } else if (!p.builtin && (p.type === "text" || p.type === "url" || p.type === "number")) hay.push(String(getValue(r, p, ctx) ?? ""));
    }
    return hay.some((h) => h.toLowerCase().includes(s));
  });
}

/* ---------- sorting ---------- */
export type Sort = { prop: string; dir: "asc" | "desc" };

function sortKey(r: Row, p: PropDef, ctx: Ctx): string | number | null {
  const v = getValue(r, p, ctx);
  if (isEmpty(v)) return null;
  const k = kindOf(p);
  if (p.type === "status") return ctx.statuses.findIndex((s) => s.id === v);
  if (p.type === "person" || p.type === "created_by" || p.type === "updated_by") {
    const first = Array.isArray(v) ? v[0] : v;
    return (ctx.members?.find((m) => m.id === first)?.name ?? (p.id === "assignees" ? r.ownerName : "") ?? String(first)).toLowerCase();
  }
  if ((k === "select" || k === "multi") && p.options?.length) {
    const first = Array.isArray(v) ? v[0] : v;
    const i = p.options.findIndex((o) => o.id === first);
    return i === -1 ? String(first).toLowerCase() : i;
  }
  if (k === "number") return Number(v);
  if (k === "checkbox") return v ? 1 : 0;
  if (k === "date") return Date.parse(String(v));
  return String(v).toLowerCase();
}

/** Multi-level sort. Empty values always go last, whatever the direction. Ties keep manual order (sortOrder), then creation. */
export function sortRows(rows: Row[], sorts: Sort[], props: PropDef[], ctx: Ctx): Row[] {
  const defs = sorts.map((s) => ({ s, p: props.find((p) => p.id === s.prop) })).filter((x): x is { s: Sort; p: PropDef } => !!x.p);
  return [...rows].sort((a, b) => {
    for (const { s, p } of defs) {
      const ka = sortKey(a, p, ctx), kb = sortKey(b, p, ctx);
      if (ka === kb) continue;
      if (ka === null) return 1;
      if (kb === null) return -1;
      const c = typeof ka === "number" && typeof kb === "number" ? ka - kb : String(ka).localeCompare(String(kb));
      if (c) return s.dir === "desc" ? -c : c;
    }
    return a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt);
  });
}

/* ---------- grouping ---------- */
export type Grouping = { prop: string; hideEmpty?: boolean } | null;
export type Group = { key: string; label: string; color: Color; rows: Row[]; value: unknown };
export const NONE = "__none__";

export function groupable(p: PropDef): boolean {
  return ["status", "select", "multi_select", "person", "checkbox", "created_by", "updated_by"].includes(p.type);
}

/** Split rows into groups in option order. Multi-valued properties put a row in every group it belongs to. */
export function groupRows(rows: Row[], grouping: Grouping, props: PropDef[], ctx: Ctx): Group[] {
  const p = grouping ? props.find((x) => x.id === grouping.prop) : undefined;
  if (!p || !grouping) return [{ key: "all", label: "", color: "gray", rows, value: null }];
  let groups: Group[];
  if (p.type === "checkbox") groups = [{ key: "true", label: "Checked", color: "green", rows: [], value: true }, { key: "false", label: "Unchecked", color: "gray", rows: [], value: false }];
  else if (p.type === "person" || p.type === "created_by" || p.type === "updated_by") groups = (ctx.members ?? []).map((m) => ({ key: m.id, label: m.name, color: "gray" as Color, rows: [], value: m.id }));
  else groups = (p.options ?? []).map((o) => ({ key: o.id, label: o.name, color: o.color, rows: [], value: o.id }));
  const none: Group = { key: NONE, label: `No ${p.name.toLowerCase()}`, color: "gray", rows: [], value: null };
  for (const r of rows) {
    const v = getValue(r, p, ctx);
    if (p.type === "checkbox") { groups[v ? 0 : 1].rows.push(r); continue; }
    const vals = (Array.isArray(v) ? v : isEmpty(v) ? [] : [v]).map(String);
    if (!vals.length) { none.rows.push(r); continue; }
    for (const val of vals) {
      let g = groups.find((x) => x.key === val);
      if (!g) { g = { key: val, label: p.id === "assignees" && r.ownerName && val === r.ownerId ? r.ownerName : val, color: "gray", rows: [], value: val }; groups.push(g); }
      g.rows.push(r);
    }
  }
  // Every task has a status, so a "No status" group would always be empty.
  const out = p.type === "checkbox" || (p.type === "status" && !none.rows.length) ? groups : [...groups, none];
  return grouping.hideEmpty ? out.filter((g) => g.rows.length) : out;
}

/* ---------- saved views ---------- */
export const VIEW_TYPES = ["table", "board", "list", "calendar", "timeline", "gallery"] as const;
export type ViewType = (typeof VIEW_TYPES)[number];
export type ViewConfig = {
  filter: FilterGroup;
  sorts: Sort[];
  groupBy: Grouping;
  collapsed: string[];
  order: string[]; // property order
  hidden: string[]; // hidden property ids
  widths: Record<string, number>;
  dateProp: string; // calendar / timeline date property
  showSubtasks: boolean; // show sub-tasks as their own rows
  cardSize: "small" | "medium" | "large";
  wrap: boolean;
};
export type View = { id: string; name: string; type: ViewType; config: ViewConfig; position: number };

const ruleSchema: z.ZodType<Rule> = z.object({ kind: z.literal("rule"), id: z.string().max(40), prop: z.string().max(80), cond: z.string().max(20) as z.ZodType<Cond>, value: z.unknown().optional() }) as z.ZodType<Rule>;
export const filterSchema: z.ZodType<FilterGroup> = z.lazy(() => z.object({ kind: z.literal("group"), id: z.string().max(40), op: z.enum(["and", "or"]), rules: z.array(z.union([ruleSchema, filterSchema])).max(30) })) as z.ZodType<FilterGroup>;
export const viewConfigSchema = z.object({
  filter: filterSchema.optional(),
  sorts: z.array(z.object({ prop: z.string().max(80), dir: z.enum(["asc", "desc"]) })).max(10).optional(),
  groupBy: z.object({ prop: z.string().max(80), hideEmpty: z.boolean().optional() }).nullable().optional(),
  collapsed: z.array(z.string().max(80)).max(200).optional(),
  order: z.array(z.string().max(80)).max(200).optional(),
  hidden: z.array(z.string().max(80)).max(200).optional(),
  widths: z.record(z.string(), z.number().min(40).max(1000)).optional(),
  dateProp: z.string().max(80).optional(),
  showSubtasks: z.boolean().optional(),
  cardSize: z.enum(["small", "medium", "large"]).optional(),
  wrap: z.boolean().optional(),
});

export const emptyFilter = (): FilterGroup => ({ kind: "group", id: "root", op: "and", rules: [] });
const DEFAULT_HIDDEN: Record<ViewType, string[]> = {
  table: ["recurrence", "createdAt", "updatedAt", "createdBy", "updatedBy"],
  board: ["status", "recurrence", "createdAt", "updatedAt", "createdBy", "updatedBy", "meeting"],
  list: ["recurrence", "createdAt", "updatedAt", "createdBy", "updatedBy", "meeting", "tags"],
  calendar: ["status", "due", "recurrence", "createdAt", "updatedAt", "createdBy", "updatedBy", "meeting", "project", "tags", "priority"],
  timeline: ["recurrence", "createdAt", "updatedAt", "createdBy", "updatedBy", "meeting", "tags", "project", "due"],
  gallery: ["recurrence", "createdAt", "updatedAt", "createdBy", "updatedBy"],
};
export function normalizeConfig(raw: unknown, type: ViewType): ViewConfig {
  const p = viewConfigSchema.safeParse(raw ?? {});
  const c = p.success ? p.data : {};
  return {
    filter: c.filter ?? emptyFilter(),
    sorts: c.sorts ?? [],
    groupBy: c.groupBy === undefined ? (type === "board" ? { prop: "status" } : null) : c.groupBy,
    collapsed: c.collapsed ?? [],
    order: c.order ?? [],
    hidden: c.hidden ?? DEFAULT_HIDDEN[type],
    widths: c.widths ?? {},
    dateProp: c.dateProp ?? "due",
    showSubtasks: c.showSubtasks ?? false,
    cardSize: c.cardSize ?? "medium",
    wrap: c.wrap ?? false,
  };
}
/** Properties in the view's order, with hidden ones flagged. Title always first. */
export function orderedProps(props: PropDef[], cfg: Pick<ViewConfig, "order" | "hidden">): (PropDef & { hidden: boolean })[] {
  const idx = (id: string) => { const i = cfg.order.indexOf(id); return i === -1 ? 1000 + props.findIndex((p) => p.id === id) : i; };
  return [...props].sort((a, b) => (a.id === "title" ? -1 : b.id === "title" ? 1 : idx(a.id) - idx(b.id))).map((p) => ({ ...p, hidden: p.id !== "title" && cfg.hidden.includes(p.id) }));
}

export const DEFAULT_VIEWS: { name: string; type: ViewType; config: Partial<ViewConfig> }[] = [
  { name: "All tasks", type: "table", config: {} },
  { name: "Board", type: "board", config: { groupBy: { prop: "status" } } },
  { name: "My tasks", type: "list", config: { filter: { kind: "group", id: "root", op: "and", rules: [{ kind: "rule", id: "r1", prop: "assignees", cond: "contains", value: ["__me__"] }] }, sorts: [{ prop: "due", dir: "asc" }] } },
  { name: "Calendar", type: "calendar", config: {} },
  { name: "Timeline", type: "timeline", config: {} },
  { name: "Gallery", type: "gallery", config: {} },
];

/** The rows a view shows: filter + search + (optionally) hide sub-tasks, then sort. */
export function viewRows(rows: Row[], cfg: ViewConfig, props: PropDef[], ctx: Ctx, q = "", extra?: FilterGroup | null): Row[] {
  let out = rows.filter((r) => matchFilter(r, cfg.filter, props, ctx) && matchFilter(r, extra, props, ctx));
  if (!cfg.showSubtasks && !q.trim()) {
    const ids = new Set(rows.map((r) => r.id));
    out = out.filter((r) => !r.parentId || !ids.has(r.parentId));
  }
  out = searchRows(out, q, props, ctx);
  return sortRows(out, cfg.sorts, props, ctx);
}

/* ---------- editing ---------- */
/** API patch (PATCH /api/tasks/[id] body) that sets one property. */
export function patchFor(p: PropDef, value: unknown): Record<string, unknown> {
  switch (p.id) {
    case "title": return { title: String(value ?? "").trim() || "Untitled" };
    case "status": return { statusKey: value };
    case "assignees": return { assigneeIds: Array.isArray(value) ? value : value ? [value] : [] };
    case "due": return { due: value ?? null };
    case "priority": return { priority: value ?? "MEDIUM" };
    case "tags": return { tags: Array.isArray(value) ? value : [] };
    case "project": return { project: value ?? null };
    case "meeting": return { meetingId: value ?? null };
    case "recurrence": return { recurrence: value ?? null };
  }
  return { props: { [p.id.replace(/^c:/, "")]: value ?? null } };
}

/** Apply an API patch to a row in the browser (optimistic update). Mirrors lib/task-update.ts. */
export function applyPatch(r: Row, patch: Record<string, unknown>, statuses: StatusOption[], members: { id: string; name: string }[] = []): Row {
  const n: Row = { ...r };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "statusKey") {
      const o = statuses.find((s) => s.id === v);
      if (o) { n.statusKey = o.id; n.status = o.group; }
    } else if (k === "status" && typeof v === "string") { n.status = v; n.statusKey = null; }
    else if (k === "assigneeIds") { const ids = (v as string[]) ?? []; n.ownerId = ids[0] ?? null; n.ownerName = members.find((m) => m.id === ids[0])?.name ?? null; n.assigneeIds = ids.slice(1); }
    else if (k === "ownerId") { n.ownerId = (v as string) ?? null; n.ownerName = members.find((m) => m.id === v)?.name ?? null; }
    else if (k === "props") n.props = { ...r.props, ...(v as Record<string, unknown>) };
    else if (k === "due") { const s = v as string | null; n.due = s ? (s.length === 10 ? `${s}T17:00:00.000Z` : new Date(s).toISOString()) : null; n.dueHasTime = !!s && s.length > 10; if (!s) n.startAt = null; }
    else if (k === "startAt") { const s = v as string | null; n.startAt = s ? (s.length === 10 ? `${s}T17:00:00.000Z` : new Date(s).toISOString()) : null; }
    else if (k === "meetingId") n.meetingId = (v as string) ?? null;
    else if (k in n) (n as Record<string, unknown>)[k] = v;
  }
  n.updatedAt = new Date().toISOString();
  return n;
}

/** For undo: the patch that puts a row's fields back the way they were. */
export function inversePatch(r: Row, patch: Record<string, unknown>): Record<string, unknown> {
  const inv: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) {
    if (k === "statusKey" || k === "status") inv.statusKey = r.statusKey ?? r.status;
    else if (k === "assigneeIds" || k === "ownerId") inv.assigneeIds = assigneesOf(r);
    else if (k === "props") inv.props = Object.fromEntries(Object.keys(patch.props as object).map((id) => [id, r.props[id] ?? null]));
    else if (k === "due") { inv.due = r.due ? (r.dueHasTime ? r.due : r.due.slice(0, 10)) : null; if (r.startAt) inv.startAt = r.startAt.slice(0, 10); }
    else if (k === "startAt") inv.startAt = r.startAt ? r.startAt.slice(0, 10) : null;
    else if (k === "meetingId") inv.meetingId = r.meetingId;
    else inv[k] = (r as Record<string, unknown>)[k] ?? null;
  }
  return inv;
}

/** Board drag: the patch that moves a row from one group to another of the grouping property. */
export function moveToGroupPatch(r: Row, p: PropDef, from: string, to: Group, ctx: Pick<Ctx, "statuses">): Record<string, unknown> | null {
  const val = to.key === NONE ? null : to.value;
  if (p.type === "checkbox") return patchFor(p, !!val);
  if (p.type === "multi_select" || p.type === "person") {
    const cur = ((getValue(r, p, ctx) as string[] | null) ?? []).filter((x) => x !== from);
    return patchFor(p, val === null ? [] : cur.includes(String(val)) ? cur : [String(val), ...cur]);
  }
  if (p.type === "status") return val === null ? null : patchFor(p, val);
  if (p.readonly) return null;
  return patchFor(p, val);
}

/** Sort position between two neighbours (fractional indexing for drag reordering). */
export function between(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 0;
  if (before === undefined) return after! - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

/** A custom property value coerced to its type (API validation). */
export function coerceValue(type: CustomType, v: unknown, options: Option[] = []): unknown {
  if (v === null || v === undefined || v === "") return null;
  switch (type) {
    case "text": return String(v).slice(0, 2000);
    case "url": { const s = String(v).trim().slice(0, 2000); return s ? (/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`) : null; }
    case "number": { const n = Number(v); return Number.isFinite(n) ? n : null; }
    case "checkbox": return v === true || v === "true";
    case "date": { const s = String(v); return /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)) ? s.slice(0, s.length > 10 ? 25 : 10) : null; }
    case "select": return options.some((o) => o.id === v) ? String(v) : null;
    case "multi_select": return (Array.isArray(v) ? v : [v]).map(String).filter((x) => options.some((o) => o.id === x)).slice(0, 50);
    case "person": return (Array.isArray(v) ? v : [v]).map(String).slice(0, 50);
  }
}

export const randomId = (prefix = "o") => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
