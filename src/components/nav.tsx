"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { ChevronRight, LogOut, Menu, Search, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppLogo } from "./logo";
import { NAV, activeGroup, activeHref, isGroup, type NavLeaf } from "./nav-config";

type Props = { workspace: string; user: string; pending: number; plan: string; unread?: number };

const STORE = "nav-open";
// React 18 only writes `inert` when given a string; `true` logs a warning and is dropped. The types say boolean.
const INERT = { inert: "" } as unknown as { inert?: boolean };

function Badge({ n, tone }: { n: number; tone: "pending" | "unread" }) {
  if (n <= 0) return null;
  return <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white", tone === "pending" ? "bg-amber-500" : "bg-sky-500")}>{n > 99 ? "99+" : n}</span>;
}

function Links({ pending, unread = 0, onNavigate }: { pending: number; unread?: number; onNavigate?: () => void }) {
  const path = usePathname();
  const current = activeHref(path);
  const here = activeGroup(path);
  // Open groups are remembered per browser; the group holding the current page always opens itself.
  const [open, setOpen] = useState<Record<string, boolean>>(() => (here ? { [here]: true } : {}));
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}"); setOpen((o) => ({ ...saved, ...o })); } catch { /* ignore */ }
  }, []);
  useEffect(() => { if (here) setOpen((o) => (o[here] ? o : { ...o, [here]: true })); }, [here]);
  const toggle = (k: string) => setOpen((o) => { const n = { ...o, [k]: !o[k] }; try { localStorage.setItem(STORE, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const count = (l: NavLeaf) => (l.badge === "pending" ? pending : l.badge === "unread" ? unread : 0);

  const leaf = (l: NavLeaf, nested = false) => {
    const active = l.href === current;
    return (
      <Link key={l.href} href={l.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
        className={cn("group relative flex items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors", nested ? "py-1.5" : "py-2",
          active ? "bg-white/[0.07] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.06)]" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground")}>
        {active && <span className={cn("absolute w-[2px] rounded-full bg-foreground", nested ? "-left-[9px] inset-y-1.5" : "left-0 inset-y-1.5")} aria-hidden />}
        <l.icon className={cn("shrink-0", nested ? "h-3.5 w-3.5" : "h-4 w-4", active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")} />
        <span className="flex-1">{l.label}</span>
        {l.badge && <Badge n={count(l)} tone={l.badge} />}
      </Link>
    );
  };

  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Main">
      {NAV.map((item) => {
        if (!isGroup(item)) return leaf(item);
        const isOpen = !!open[item.key];
        const contains = item.key === here;
        const hidden = item.children.reduce((a, c) => a + count(c), 0); // badges stay visible when the group is collapsed
        return (
          <div key={item.key}>
            <button type="button" onClick={() => toggle(item.key)} aria-expanded={isOpen} aria-controls={`nav-${item.key}`}
              className={cn("group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors", contains ? "font-medium text-foreground" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground")}>
              <item.icon className={cn("h-4 w-4 shrink-0", contains ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")} />
              <span className="flex-1 text-left">{item.label}</span>
              {!isOpen && hidden > 0 && <span className="h-2 w-2 rounded-full bg-amber-500" aria-label={`${hidden} waiting`} />}
              <ChevronRight className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200", isOpen && "rotate-90")} aria-hidden />
            </button>
            <div id={`nav-${item.key}`} className={cn("grid transition-[grid-template-rows] duration-200", isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
              <div className="overflow-hidden">
                <div className="ml-[1.15rem] mt-0.5 space-y-0.5 border-l border-white/[0.08] pb-1.5 pl-2" {...(!isOpen ? INERT : {})}>
                  {item.children.map((c) => leaf(c, true))}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function Footer({ workspace, user, plan }: Omit<Props, "pending" | "unread">) {
  const initials = (workspace || "A").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="space-y-2.5 border-t border-sidebar-border p-3">
      {plan === "FREE" && (
        <Link href="/billing" className="group relative block overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-white/[0.08] to-white/[0.02] p-3 transition-colors hover:border-white/20">
          <span className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <span className="flex items-center gap-1.5 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5" /> Upgrade to Pro</span>
          <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">More recording hours, integrations and AI questions.</span>
          <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-foreground/90 group-hover:text-foreground">See plans <ChevronRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      )}
      <div className="flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-white/[0.04]">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-foreground text-xs font-semibold text-background">{initials}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium leading-5">{workspace}</div>
          <div className="truncate text-[11px] text-muted-foreground">{user}</div>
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
        <Link href="/dashboard" className="mx-3 mb-1 mt-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-white/[0.04]"><AppLogo size={24} /></Link>
        <Links pending={p.pending} unread={p.unread} />
        <Footer workspace={p.workspace} user={p.user} plan={p.plan} />
      </aside>
      {/* mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-sidebar/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/dashboard"><AppLogo size={26} /></Link>
        <div className="flex items-center gap-1">
        <button aria-label="Open AI assistant" onClick={() => window.dispatchEvent(new CustomEvent("app:ai"))} className="rounded-md p-2 hover:bg-muted"><Sparkles className="h-5 w-5" /></button>
        <button aria-label="Search" onClick={() => window.dispatchEvent(new Event("app:palette"))} className="rounded-md p-2 hover:bg-muted"><Search className="h-5 w-5" /></button>
        <button aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="relative rounded-md p-2 hover:bg-muted"><Menu className="h-5 w-5" />{p.pending > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500" />}</button>
        </div>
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
