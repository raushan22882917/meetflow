import Link from "next/link";
import { dayIn } from "@/lib/tz";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";

type T = { id: string; title: string; due: Date | null; status: string; owner: string | null };

/** Month grid of task due dates (in the viewer's time zone). Overdue open tasks are red, done tasks muted. */
export function TaskCalendar({ tasks, tz, month, base }: { tasks: T[]; tz: string; month?: string; base: Record<string, string | undefined> }) {
  const now = new Date();
  const today = dayIn(now, tz);
  const [y, mo] = /^\d{4}-\d{2}$/.test(month ?? "") ? month!.split("-").map(Number) : [today.y, today.m];
  const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => (i < lead || i >= lead + days ? null : i - lead + 1));
  const byDay = new Map<number, T[]>();
  let undated = 0;
  for (const t of tasks) {
    if (!t.due) { undated++; continue; }
    const p = dayIn(t.due, tz);
    if (p.y === y && p.m === mo) byDay.set(p.d, [...(byDay.get(p.d) ?? []), t]);
  }
  const key = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const link = (m: string) => `/tasks?${new URLSearchParams({ ...Object.fromEntries(Object.entries(base).filter(([k, v]) => v && k !== "m")) as Record<string, string>, view: "calendar", m })}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</CardTitle>
        <span className="flex gap-3 text-xs"><Link className="hover:underline" href={link(key(new Date(Date.UTC(y, mo - 2, 1))))}>← Prev</Link><Link className="hover:underline" href={link(key(new Date(Date.UTC(today.y, today.m - 1, 1))))}>Today</Link><Link className="hover:underline" href={link(key(new Date(Date.UTC(y, mo, 1))))}>Next →</Link></span>
      </CardHeader>
      <div className="grid grid-cols-7 border-b border-border text-center text-[11px] text-muted-foreground">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1.5">{d}</div>)}</div>
      <div className="grid grid-cols-7">
        {cells.map((d, i) => {
          const isToday = d !== null && y === today.y && mo === today.m && d === today.d;
          const list = d ? byDay.get(d) ?? [] : [];
          return (
            <div key={i} className={`min-h-[92px] border-b border-r border-border p-1 text-xs ${d === null ? "bg-muted/20" : ""}`}>
              {d !== null && <div className={`mb-1 grid h-5 w-5 place-items-center rounded-full ${isToday ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{d}</div>}
              <div className="space-y-0.5">
                {list.slice(0, 3).map((t) => {
                  const overdue = t.status !== "DONE" && t.due! < now;
                  return <div key={t.id} title={`${t.title}${t.owner ? ` · ${t.owner}` : ""}`} className={`truncate rounded px-1 py-0.5 ${t.status === "DONE" ? "bg-muted text-muted-foreground line-through" : overdue ? "bg-red-400/15 text-red-300" : "bg-sky-400/15 text-sky-300"}`}>{t.title}</div>;
                })}
                {list.length > 3 && <div className="px-1 text-muted-foreground">+{list.length - 3} more</div>}
              </div>
            </div>
          );
        })}
      </div>
      {undated > 0 && <p className="p-3 text-xs text-muted-foreground">{undated} task{undated === 1 ? " has" : "s have"} no due date and {undated === 1 ? "isn't" : "aren't"} shown here.</p>}
    </Card>
  );
}
