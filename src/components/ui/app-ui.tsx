import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  default: "text-foreground",
  red: "text-red-300",
  amber: "text-amber-300",
  green: "text-emerald-300",
  sky: "text-sky-300",
} as const;

/** Number tile used across the app (same look as the Team page stats). */
export function StatCard({ label, value, hint, href, icon: Icon, tone = "default", children }: { label: string; value: React.ReactNode; hint?: React.ReactNode; href?: string; icon?: LucideIcon; tone?: keyof typeof TONES; children?: React.ReactNode }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow truncate">{label}</p>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden />}
      </div>
      <p className={cn("font-display mt-2 text-3xl leading-none", TONES[tone])}>{value}</p>
      {hint && <p className="mt-2.5 hidden text-xs text-muted-foreground sm:block">{hint}</p>}
      {children}
    </>
  );
  const cls = "group block min-w-0 rounded-2xl border border-border bg-card/50 p-4 shadow-soft sm:p-5";
  return href ? <Link href={href} className={cn(cls, "card-lift hover:bg-card")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Friendly empty state: icon, one line of what goes here, and the next step. */
export function EmptyState({ icon: Icon, title, body, action, className }: { icon: LucideIcon; title: string; body?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <span className="grid h-12 w-12 place-items-center rounded-2xl border border-dashed border-white/20 bg-background text-muted-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
      <p className="mt-4 font-medium">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Small round initials, coloured from the name so people are easy to tell apart. */
export function Initials({ name, className }: { name: string; className?: string }) {
  const initials = (name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white ring-1 ring-white/10", className)} style={{ background: `linear-gradient(135deg, hsl(${h} 32% 34%), hsl(${(h + 40) % 360} 28% 24%))` }} aria-hidden>
      {initials}
    </span>
  );
}

/** Calendar-style date block for lists of meetings. */
export function DateBlock({ date, tz }: { date: Date; tz: string }) {
  const mon = date.toLocaleDateString("en", { month: "short", timeZone: tz });
  const day = date.toLocaleDateString("en", { day: "numeric", timeZone: tz });
  return (
    <span className="grid h-11 w-11 shrink-0 place-content-center rounded-xl border border-border bg-background text-center leading-none">
      <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{mon}</span>
      <span className="mt-0.5 text-base font-semibold">{day}</span>
    </span>
  );
}
