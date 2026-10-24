/** Date windows used by the list filters. `now` is injectable for tests. Windows are in UTC day boundaries of the viewer's "today". */
export type When = "today" | "7d" | "30d" | "90d" | "week" | "month" | "overdue" | "none";
export const WHEN_VALUES = ["today", "7d", "30d", "90d", "week", "month", "overdue", "none"] as const;
const DAY = 86400_000;
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Past windows for meetings: "7d" = the last 7 days including today. */
export function pastRange(w: string | undefined, now = new Date()): { gte: Date } | undefined {
  const t = startOfDay(now).getTime();
  if (w === "today") return { gte: new Date(t) };
  const n = w === "7d" ? 7 : w === "30d" ? 30 : w === "90d" ? 90 : 0;
  return n ? { gte: new Date(t - (n - 1) * DAY) } : undefined;
}

/** Due-date windows for tasks. `none` means no due date, `overdue` means before today. */
export function dueRange(w: string | undefined, now = new Date()): { lt?: Date; gte?: Date } | null | undefined {
  const t = startOfDay(now).getTime();
  if (w === "none") return null;
  if (w === "overdue") return { lt: new Date(t) };
  if (w === "today") return { gte: new Date(t), lt: new Date(t + DAY) };
  if (w === "week") return { gte: new Date(t), lt: new Date(t + 7 * DAY) };
  if (w === "month") return { gte: new Date(t), lt: new Date(t + 30 * DAY) };
  return undefined;
}

export const pick = <T extends string>(v: string | undefined, allowed: readonly T[]): T | undefined => (allowed as readonly string[]).includes(v ?? "") ? (v as T) : undefined;
