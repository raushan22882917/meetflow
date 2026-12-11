"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { Bell, CreditCard, HelpCircle, LogOut, Search, Settings, Sparkles } from "lucide-react";
import { CommandPalette } from "./command-palette";

type N = { id: string; text: string; href: string | null; readAt: string | null; createdAt: string };

function useOutside(ref: React.RefObject<HTMLElement | null>, on: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) on(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, on]);
}

/** Desktop top bar: quick search (Cmd+K), notifications, help and the account menu. */
export function Topbar({ user, name, unread }: { user: string; name: string; unread: number }) {
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState<null | "bell" | "help" | "user">(null);
  const [notes, setNotes] = useState<N[] | null>(null);
  const [count, setCount] = useState(unread);
  const box = useRef<HTMLDivElement>(null);
  useOutside(box, () => setMenu(null));

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); } };
    const open = () => setPalette(true);
    window.addEventListener("keydown", h);
    window.addEventListener("app:palette", open);
    return () => { window.removeEventListener("keydown", h); window.removeEventListener("app:palette", open); };
  }, []);

  async function openBell() {
    setMenu(menu === "bell" ? null : "bell");
    if (menu !== "bell") {
      const r = await fetch("/api/notifications").catch(() => null);
      if (r?.ok) { const j = await r.json(); setNotes(j.notifications.slice(0, 6)); }
    }
  }
  const initials = (name || user || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const item = "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent";

  return (
    <>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <div className="sticky top-0 z-20 hidden items-center gap-3 border-b border-border bg-background/80 px-6 py-2.5 backdrop-blur md:flex lg:px-8">
        <button onClick={() => setPalette(true)} className="flex h-9 w-full max-w-md items-center gap-2.5 rounded-lg border border-border bg-card/60 px-3 text-sm text-muted-foreground transition-colors hover:bg-card" aria-label="Open search and commands">
          <Search className="h-4 w-4" aria-hidden /><span className="flex-1 text-left">Search or jump to…</span>
          <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
        </button>
        <div ref={box} className="relative ml-auto flex items-center gap-1">
          <button onClick={() => window.dispatchEvent(new CustomEvent("app:ai"))} aria-label="Open AI assistant" title="AI assistant (⌘J)" className="mr-1 flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card/60 px-2.5 text-xs font-medium hover:bg-accent"><Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />Ask AI</button>
          <button onClick={openBell} aria-label={`Notifications${count ? `, ${count} unread` : ""}`} aria-expanded={menu === "bell"} className="relative rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground">
            <Bell className="h-4 w-4" />{count > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-sky-500" />}
          </button>
          <button onClick={() => setMenu(menu === "help" ? null : "help")} aria-label="Help" aria-expanded={menu === "help"} className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground"><HelpCircle className="h-4 w-4" /></button>
          <button onClick={() => setMenu(menu === "user" ? null : "user")} aria-label="Account menu" aria-expanded={menu === "user"} className="ml-1 grid h-8 w-8 place-items-center rounded-full brand-gradient text-xs font-semibold text-brand-foreground">{initials}</button>

          {menu === "bell" && (
            <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
              <div className="flex items-center justify-between border-b border-border px-3 py-2 text-sm font-medium">Notifications
                {count > 0 && <button className="text-xs font-normal text-muted-foreground hover:text-foreground" onClick={async () => { await fetch("/api/notifications", { method: "POST", body: "{}" }); setCount(0); setNotes((n) => n?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })) ?? n); }}>Mark all read</button>}
              </div>
              <div className="max-h-80 divide-y divide-border overflow-y-auto">
                {notes === null && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
                {notes?.map((n) => <Link key={n.id} href={n.href ?? "/inbox"} onClick={() => setMenu(null)} className="flex gap-2 p-3 text-sm hover:bg-accent"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-sky-400"}`} /><span className={n.readAt ? "text-muted-foreground" : ""}>{n.text}</span></Link>)}
                {notes?.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">You're all caught up.</p>}
              </div>
              <Link href="/inbox" onClick={() => setMenu(null)} className="block border-t border-border px-3 py-2 text-center text-xs text-muted-foreground hover:text-foreground">Open inbox</Link>
            </div>
          )}
          {menu === "help" && (
            <div className="absolute right-0 top-11 w-60 rounded-xl border border-border bg-card p-1.5 shadow-xl">
              <Link href="/docs" className={item} onClick={() => setMenu(null)}>Documentation</Link>
              <Link href="/guides" className={item} onClick={() => setMenu(null)}>Guides</Link>
              <Link href="/status" className={item} onClick={() => setMenu(null)}>System status</Link>
              <button className={`${item} w-full text-left`} onClick={() => { setMenu(null); window.dispatchEvent(new KeyboardEvent("keydown", { key: "?" })); }}>Keyboard shortcuts <span className="ml-auto font-mono text-xs text-muted-foreground">?</span></button>
            </div>
          )}
          {menu === "user" && (
            <div className="absolute right-0 top-11 w-60 rounded-xl border border-border bg-card p-1.5 shadow-xl">
              <div className="border-b border-border px-2.5 pb-2 pt-1.5"><div className="truncate text-sm font-medium">{name}</div><div className="truncate text-xs text-muted-foreground">{user}</div></div>
              <Link href="/settings" className={item} onClick={() => setMenu(null)}><Settings className="h-4 w-4" />Settings</Link>
              <Link href="/billing" className={item} onClick={() => setMenu(null)}><CreditCard className="h-4 w-4" />Plan and billing</Link>
              <button className={`${item} w-full`} onClick={() => signOut({ callbackUrl: "/" })}><LogOut className="h-4 w-4" />Sign out</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
