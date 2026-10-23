export const RULES = ["daily", "weekly", "monthly"] as const;
export type Rule = (typeof RULES)[number];
export const isRule = (v: unknown): v is Rule => RULES.includes(v as Rule);

/** Next due date for a recurring task: one interval after the previous due date (or today if it had none), never in the past. */
export function nextDue(prev: Date | null, rule: Rule, now = new Date()): Date {
  const base = new Date(prev ?? now);
  const step = (d: Date) => {
    const x = new Date(d);
    if (rule === "daily") x.setUTCDate(x.getUTCDate() + 1);
    else if (rule === "weekly") x.setUTCDate(x.getUTCDate() + 7);
    else {
      const day = x.getUTCDate();
      x.setUTCDate(1);
      x.setUTCMonth(x.getUTCMonth() + 1);
      const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
      x.setUTCDate(Math.min(day, last)); // Jan 31 -> Feb 28, not Mar 3
    }
    return x;
  };
  let next = step(base);
  while (next.getTime() < now.getTime() - 86400_000) next = step(next); // a long-overdue task doesn't spawn a stale one
  return next;
}
