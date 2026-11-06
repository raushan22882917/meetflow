import type { LucideIcon } from "lucide-react";

/** Page title row shared by every in-app page. `icon` and `eyebrow` are optional. */
export function PageHeader({ title, sub, children, icon: Icon, eyebrow }: { title: string; sub?: string; children?: React.ReactNode; icon?: LucideIcon; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 items-start gap-4">
        {Icon && <span className="mt-1 hidden h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-card shadow-soft sm:grid"><Icon className="h-5 w-5" aria-hidden /></span>}
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
          <h1 className="font-display text-3xl tracking-tight sm:text-[2.1rem]">{title}</h1>
          {sub && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{sub}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
