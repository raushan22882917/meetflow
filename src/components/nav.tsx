"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { BarChart3, BookMarked, Activity, Bell, FolderKanban, Workflow, CalendarDays, FileText, Search, ClipboardCheck, Code2, CreditCard, LayoutDashboard, ListTodo, LogOut, Menu, Plug, ScrollText, Settings, Users, Video, X, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppLogo } from "./logo";

const groups = [
  { label: "Work", items: [["/dashboard", "Dashboard", LayoutDashboard], ["/calendar", "Calendar", CalendarDays], ["/meetings", "Meetings", Video], ["/ask", "Ask AI", Sparkles], ["/search", "Search", Search], ["/digest", "Digest", FileText], ["/review", "Review", ClipboardCheck], ["/tasks", "Tasks", ListTodo], ["/projects", "Projects", FolderKanban], ["/decisions", "Decisions", BookMarked], ["/inbox", "Inbox", Bell], ["/activity", "Activity", Activity]] },
  { label: "Connect", items: [["/automations", "Automations", Workflow], ["/integrations", "Integrations", Plug], ["/developers", "Developers", Code2]] },
  { label: "Workspace", items: [["/team", "Team", Users], ["/analytics", "Analytics", BarChart3], ["/audit", "Audit log", ScrollText], ["/settings", "Settings", Settings], ["/billing", "Billing", CreditCard]] },
] as const;

type Props = { workspace: string; user: string; pending: number; plan: string; unread?: number };

function Links({ pending, unread = 0, onNavigate }: { pending: number; unread?: number; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
      {groups.map((g) => (
        <div key={g.label}>
          <div className="eyebrow mb-1.5 px-2.5">{g.label}</div>
          <div className="space-y-0.5">
            {g.items.map(([href, label, Icon]) => {
              const active = path === href || path.startsWith(href + "/");
              return (
                <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                  className={cn("group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                    active ? "bg-brand/10 font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}>
                  {active && <span className="absolute inset-y-1 left-0 w-[3px] rounded-full brand-gradient" />}
                  <Icon className={cn("h-4 w-4 shrink-0", active ? "text-brand" : "text-muted-foreground group-hover:text-foreground")} />
                  <span className="flex-1">{label}</span>
                  {href === "/inbox" && unread > 0 && <span className="rounded-full bg-sky-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">{unread}</span>}
                  {href === "/review" && pending > 0 && <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">{pending}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function Footer({ workspace, user, plan }: Omit<Props, "pending" | "unread">) {
  const initials = (workspace || "A").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="space-y-3 border-t border-sidebar-border p-3">
      {plan === "FREE" && (
        <Link href="/billing" className="group flex items-center gap-2 overflow-hidden rounded-lg border border-brand/25 bg-brand/10 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-brand/15">
          <Sparkles className="h-3.5 w-3.5 text-brand" /> Upgrade for unlimited meetings
        </Link>
      )}
      <div className="flex items-center gap-2.5 rounded-lg border border-sidebar-border bg-accent/30 p-2">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full brand-gradient text-xs font-semibold text-brand-foreground">{initials}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{workspace}</div>
          <div className="truncate text-xs text-muted-foreground">{user}</div>
        </div>
        <button aria-label="Sign out" title="Sign out" onClick={() => signOut({ callbackUrl: "/" })} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><LogOut className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function Nav(p: Props) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);
  return (
    <>
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <Link href="/dashboard" className="px-5 py-5"><AppLogo size={26} /></Link>
        <Links pending={p.pending} unread={p.unread} />
        <Footer workspace={p.workspace} user={p.user} plan={p.plan} />
      </aside>
      {/* mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-sidebar/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/dashboard"><AppLogo size={26} /></Link>
        <button aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="relative rounded-md p-2 hover:bg-muted"><Menu className="h-5 w-5" />{p.pending > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500" />}</button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3"><AppLogo size={26} /><button aria-label="Close menu" onClick={() => setOpen(false)} className="rounded-md p-2 hover:bg-muted"><X className="h-5 w-5" /></button></div>
            <Links pending={p.pending} unread={p.unread} onNavigate={() => setOpen(false)} />
            <Footer workspace={p.workspace} user={p.user} plan={p.plan} />
          </div>
        </div>
      )}
    </>
  );
}
