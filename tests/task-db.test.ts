import { describe, expect, it } from "vitest";
import {
  applyPatch, between, builtinProps, coerceValue, countRules, DEFAULT_STATUSES, effectiveStatus, getValue, groupRows, inversePatch, matchFilter,
  moveToGroupPatch, normalizeConfig, normalizeStatuses, orderedProps, patchFor, searchRows, sortRows, viewRows, withinRange,
  type Ctx, type FilterGroup, type PropDef, type Row, type StatusOption,
} from "@/lib/task-db";

const statuses: StatusOption[] = [...DEFAULT_STATUSES, { id: "blocked", name: "Blocked", color: "red", group: "IN_PROGRESS" }];
const tags = [{ id: "t1", name: "Bug", color: "red" as const }, { id: "t2", name: "Docs", color: "blue" as const }];
const sizeProp = { id: "c:size", name: "Size", type: "select" as const, options: [{ id: "s", name: "S", color: "gray" as const }, { id: "l", name: "L", color: "gray" as const }] };
const props: PropDef[] = [
  ...builtinProps({ statuses, tags, projects: [{ id: "Web", name: "Web", color: "gray" }], meetings: [] }),
  sizeProp,
  { id: "c:points", name: "Points", type: "number" },
  { id: "c:ok", name: "Approved", type: "checkbox" },
  { id: "c:note", name: "Note", type: "text" },
];
const members = [{ id: "u1", name: "Asha" }, { id: "u2", name: "Bilal" }];
const ctx: Ctx = { statuses, me: "u1", tz: "UTC", now: new Date("2026-11-06T10:00:00Z"), members };

let n = 0;
function row(p: Partial<Row> = {}): Row {
  n++;
  return {
    id: `r${n}`, title: `Task ${n}`, status: "TODO", statusKey: null, priority: "MEDIUM", ownerId: null, ownerName: null, assigneeIds: [],
    due: null, startAt: null, dueHasTime: false, tags: [], project: null, meetingId: null, meetingTitle: null, recurrence: null, props: {},
    parentId: null, sortOrder: 0, createdAt: `2026-11-0${(n % 5) + 1}T00:00:00.000Z`, updatedAt: "2026-11-06T00:00:00.000Z", createdById: null, updatedById: null,
    checklist: [], link: null, description: null, sourceQuote: null, hasBody: false, comments: 0, ...p,
  };
}
const f = (op: "and" | "or", rules: FilterGroup["rules"]): FilterGroup => ({ kind: "group", id: "g", op, rules });
const rule = (prop: string, cond: string, value?: unknown) => ({ kind: "rule" as const, id: Math.random().toString(), prop, cond: cond as never, value });

describe("statuses", () => {
  it("keeps at least one option per group", () => {
    const s = normalizeStatuses([{ id: "x", name: "Waiting", color: "gray", group: "TODO" }]);
    expect(s.map((o) => o.group).sort()).toEqual(["DONE", "IN_PROGRESS", "TODO"]);
    expect(normalizeStatuses("junk")).toEqual(DEFAULT_STATUSES);
  });
  it("uses the custom status only while it matches the task's real status", () => {
    expect(effectiveStatus({ status: "IN_PROGRESS", statusKey: "blocked" }, statuses).name).toBe("Blocked");
    // An integration moved the task to DONE: the stale custom key is ignored.
    expect(effectiveStatus({ status: "DONE", statusKey: "blocked" }, statuses).id).toBe("DONE");
    expect(effectiveStatus({ status: "TODO", statusKey: "gone" }, statuses).id).toBe("TODO");
  });
});

describe("filters", () => {
  const a = row({ title: "Fix login bug", status: "IN_PROGRESS", statusKey: "blocked", ownerId: "u1", tags: ["t1"], priority: "HIGH", due: "2026-11-04T17:00:00.000Z", props: { size: "l", points: 5, ok: true } });
  const b = row({ title: "Write docs", ownerId: "u2", assigneeIds: ["u1"], tags: ["t2"], due: "2026-11-10T17:00:00.000Z", props: { size: "s", points: 2 } });
  const c = row({ title: "Plan offsite", status: "DONE", due: "2026-11-01T17:00:00.000Z" });
  const all = [a, b, c];
  const run = (g: FilterGroup) => all.filter((r) => matchFilter(r, g, props, ctx)).map((r) => r.id);

  it("text, select, multi and person conditions", () => {
    expect(run(f("and", [rule("title", "contains", "DOC")]))).toEqual([b.id]);
    expect(run(f("and", [rule("title", "starts_with", "plan")]))).toEqual([c.id]);
    expect(run(f("and", [rule("status", "is", ["blocked"])]))).toEqual([a.id]);
    expect(run(f("and", [rule("status", "is_not", ["TODO"])]))).toEqual([a.id, c.id]);
    expect(run(f("and", [rule("tags", "contains", ["t1", "t2"])]))).toEqual([a.id, b.id]);
    expect(run(f("and", [rule("tags", "is_empty")]))).toEqual([c.id]);
    expect(run(f("and", [rule("assignees", "contains", ["__me__"])]))).toEqual([a.id, b.id]);
    expect(run(f("and", [rule("assignees", "not_contains", ["u2"])]))).toEqual([a.id, c.id]);
  });
  it("custom number, select and checkbox properties", () => {
    expect(run(f("and", [rule("c:points", "gt", 3)]))).toEqual([a.id]);
    expect(run(f("and", [rule("c:points", "lte", "2")]))).toEqual([b.id]);
    expect(run(f("and", [rule("c:points", "is_empty")]))).toEqual([c.id]);
    expect(run(f("and", [rule("c:size", "is", ["s"])]))).toEqual([b.id]);
    expect(run(f("and", [rule("c:ok", "is", true)]))).toEqual([a.id]);
    expect(run(f("and", [rule("c:ok", "is", false)]))).toEqual([b.id, c.id]);
  });
  it("dates: exact, relative, and overdue skips done tasks", () => {
    expect(run(f("and", [rule("due", "before", "2026-11-05")]))).toEqual([a.id, c.id]);
    expect(run(f("and", [rule("due", "on_or_after", "today")]))).toEqual([b.id]);
    expect(run(f("and", [rule("due", "within", "overdue")]))).toEqual([a.id]);
    expect(run(f("and", [rule("due", "within", "next_week")]))).toEqual([b.id]);
    expect(withinRange("this_month", "2026-11-06")).toEqual(["2026-11-01", "2026-11-30"]);
    expect(withinRange("this_week", "2026-11-06")).toEqual(["2026-11-02", "2026-11-08"]);
  });
  it("and / or and nested groups", () => {
    expect(run(f("or", [rule("priority", "is", ["HIGH"]), rule("status", "is", ["DONE"])]))).toEqual([a.id, c.id]);
    const nested = f("and", [rule("due", "is_not_empty"), f("or", [rule("tags", "contains", ["t2"]), rule("status", "is", ["DONE"])])]);
    expect(run(nested)).toEqual([b.id, c.id]);
    expect(countRules(nested)).toBe(3);
  });
  it("rules without a value yet don't hide anything", () => {
    expect(run(f("and", [rule("title", "contains", ""), rule("tags", "contains", [])]))).toHaveLength(3);
  });
  it("search looks at names, tags and assignees", () => {
    expect(searchRows(all, "bilal", props, ctx).map((r) => r.id)).toEqual([b.id]);
    expect(searchRows(all, "bug", props, ctx).map((r) => r.id)).toEqual([a.id]);
  });
});

describe("sorting", () => {
  const x = row({ title: "b", priority: "LOW", due: "2026-11-09T17:00:00.000Z", props: { points: 3 } });
  const y = row({ title: "a", priority: "HIGH", props: { points: 1 } });
  const z = row({ title: "c", priority: "HIGH", due: "2026-11-02T17:00:00.000Z", props: { points: 3 } });
  const ids = (rs: Row[]) => rs.map((r) => r.title);
  it("sorts by one property, empty values last in both directions", () => {
    expect(ids(sortRows([x, y, z], [{ prop: "due", dir: "asc" }], props, ctx))).toEqual(["c", "b", "a"]);
    expect(ids(sortRows([x, y, z], [{ prop: "due", dir: "desc" }], props, ctx))).toEqual(["b", "c", "a"]);
    expect(ids(sortRows([x, y, z], [{ prop: "title", dir: "desc" }], props, ctx))).toEqual(["c", "b", "a"]);
  });
  it("multi-level: priority by option order, then points descending", () => {
    expect(ids(sortRows([x, y, z], [{ prop: "priority", dir: "asc" }, { prop: "c:points", dir: "desc" }], props, ctx))).toEqual(["c", "a", "b"]);
  });
  it("falls back to manual order", () => {
    const p = row({ title: "p", sortOrder: 2 }), q = row({ title: "q", sortOrder: 1 });
    expect(ids(sortRows([p, q], [], props, ctx))).toEqual(["q", "p"]);
  });
});

describe("grouping", () => {
  it("groups by status in option order, with custom statuses", () => {
    const rows = [row({ status: "DONE" }), row({ status: "IN_PROGRESS", statusKey: "blocked" }), row()];
    const g = groupRows(rows, { prop: "status" }, props, ctx);
    expect(g.map((x) => [x.key, x.rows.length])).toEqual([["TODO", 1], ["IN_PROGRESS", 0], ["blocked", 1], ["DONE", 1]]);
  });
  it("puts multi-valued rows in every group and adds an empty group", () => {
    const rows = [row({ tags: ["t1", "t2"] }), row()];
    const g = groupRows(rows, { prop: "tags" }, props, ctx);
    expect(g.map((x) => [x.label, x.rows.length])).toEqual([["Bug", 1], ["Docs", 1], ["No tags", 1]]);
    expect(groupRows(rows, { prop: "tags", hideEmpty: true }, props, ctx)).toHaveLength(3);
    expect(groupRows([row()], { prop: "tags", hideEmpty: true }, props, ctx).map((x) => x.label)).toEqual(["No tags"]);
  });
  it("groups by person and checkbox", () => {
    const rows = [row({ ownerId: "u2" }), row({ props: { ok: true } })];
    expect(groupRows(rows, { prop: "assignees" }, props, ctx).map((x) => x.rows.length)).toEqual([0, 1, 1]);
    expect(groupRows(rows, { prop: "c:ok" }, props, ctx).map((x) => [x.label, x.rows.length])).toEqual([["Checked", 1], ["Unchecked", 1]]);
  });
  it("no grouping gives one group", () => {
    expect(groupRows([row()], null, props, ctx)).toHaveLength(1);
  });
});

describe("views", () => {
  it("normalizes stored config with defaults per layout", () => {
    const b = normalizeConfig({}, "board");
    expect(b.groupBy).toEqual({ prop: "status" });
    expect(normalizeConfig({ groupBy: null }, "table").groupBy).toBeNull();
    expect(normalizeConfig({ sorts: "bad" }, "table").sorts).toEqual([]);
  });
  it("orders properties with title first and flags hidden ones", () => {
    const o = orderedProps(props, { order: ["due", "status"], hidden: ["status"] });
    expect(o.slice(0, 3).map((p) => p.id)).toEqual(["title", "due", "status"]);
    expect(o.find((p) => p.id === "status")!.hidden).toBe(true);
  });
  it("hides sub-tasks unless asked, but search finds them", () => {
    const parent = row({ title: "Parent" }), kid = row({ title: "Kid", parentId: parent.id });
    const cfg = normalizeConfig({}, "table");
    expect(viewRows([parent, kid], cfg, props, ctx).map((r) => r.title)).toEqual(["Parent"]);
    expect(viewRows([parent, kid], { ...cfg, showSubtasks: true }, props, ctx)).toHaveLength(2);
    expect(viewRows([parent, kid], cfg, props, ctx, "kid").map((r) => r.title)).toEqual(["Kid"]);
  });
});

describe("editing, bulk and undo", () => {
  it("builds API patches for built-in and custom properties", () => {
    const p = (id: string) => props.find((x) => x.id === id)!;
    expect(patchFor(p("status"), "blocked")).toEqual({ statusKey: "blocked" });
    expect(patchFor(p("assignees"), "u1")).toEqual({ assigneeIds: ["u1"] });
    expect(patchFor(p("c:size"), "s")).toEqual({ props: { size: "s" } });
    expect(patchFor(p("title"), "  ")).toEqual({ title: "Untitled" });
  });
  it("applies a patch locally and the inverse restores it", () => {
    const r = row({ ownerId: "u1", assigneeIds: ["u2"], status: "TODO", due: "2026-11-04T17:00:00.000Z", props: { size: "l" } });
    const patch = { statusKey: "blocked", assigneeIds: ["u2"], due: "2026-11-20", props: { size: "s" } };
    const next = applyPatch(r, patch, statuses, members);
    expect(next.status).toBe("IN_PROGRESS");
    expect(next.statusKey).toBe("blocked");
    expect(next.ownerId).toBe("u2");
    expect(next.ownerName).toBe("Bilal");
    expect(next.due).toBe("2026-11-20T17:00:00.000Z");
    expect(next.props.size).toBe("s");
    const back = applyPatch(next, inversePatch(r, patch), statuses, members);
    for (const k of ["status", "ownerId", "assigneeIds", "due", "props"] as const) expect(back[k]).toEqual(r[k]);
  });
  it("moves a card between board groups", () => {
    const r = row({ tags: ["t1"] });
    const tagsProp = props.find((x) => x.id === "tags")!;
    const g = groupRows([r], { prop: "tags" }, props, ctx);
    expect(moveToGroupPatch(r, tagsProp, "t1", g.find((x) => x.key === "t2")!, ctx)).toEqual({ tags: ["t2"] });
    expect(moveToGroupPatch(r, tagsProp, "t1", g.find((x) => x.label === "No tags")!, ctx)).toEqual({ tags: [] });
    const sg = groupRows([r], { prop: "status" }, props, ctx);
    expect(moveToGroupPatch(r, props.find((x) => x.id === "status")!, "TODO", sg.find((x) => x.key === "DONE")!, ctx)).toEqual({ statusKey: "DONE" });
  });
  it("fractional positions for drag reordering", () => {
    expect(between(1, 2)).toBe(1.5);
    expect(between(undefined, 2)).toBe(1);
    expect(between(4, undefined)).toBe(5);
    expect(between(undefined, undefined)).toBe(0);
  });
  it("coerces custom property values to their type", () => {
    expect(coerceValue("number", "4.5")).toBe(4.5);
    expect(coerceValue("number", "abc")).toBeNull();
    expect(coerceValue("url", "example.com")).toBe("https://example.com");
    expect(coerceValue("checkbox", "true")).toBe(true);
    expect(coerceValue("date", "2026-11-06")).toBe("2026-11-06");
    expect(coerceValue("date", "soon")).toBeNull();
    expect(coerceValue("select", "s", sizeProp.options)).toBe("s");
    expect(coerceValue("select", "zz", sizeProp.options)).toBeNull();
    expect(coerceValue("multi_select", ["s", "zz", "l"], sizeProp.options)).toEqual(["s", "l"]);
    expect(coerceValue("text", "")).toBeNull();
  });
  it("reads custom values by property id", () => {
    expect(getValue(row({ props: { points: 3 } }), props.find((x) => x.id === "c:points")!, ctx)).toBe(3);
    expect(getValue(row(), props.find((x) => x.id === "c:points")!, ctx)).toBeNull();
  });
});
