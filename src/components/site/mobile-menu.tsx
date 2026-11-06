"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronRight, Menu, X } from "lucide-react";

export function MobileMenu({ links }: { links: [string, string][] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", esc);
    document.addEventListener("pointerdown", away);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.removeEventListener("pointerdown", away); document.body.style.overflow = prev; };
  }, [open]);
  return (
    <div ref={root} className="md:hidden">
      <button aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(!open)} className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/10">
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>
      {open && (
          <div id="mobile-menu" className="menu-pop absolute inset-x-0 top-[calc(100%+0.5rem)] rounded-2xl border border-white/10 bg-card/95 p-2 shadow-2xl backdrop-blur-xl">
            <nav aria-label="Main">
              {links.map(([href, label]) => (
                <Link key={href} href={href} onClick={() => setOpen(false)} className="flex items-center justify-between rounded-xl px-3.5 py-3 text-[15px] text-foreground/90 hover:bg-white/[0.06]">
                  {label}<ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                </Link>
              ))}
            </nav>
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border p-1.5 pt-3">
              <Link href="/login" onClick={() => setOpen(false)} className="rounded-xl border border-border bg-muted/30 py-2.5 text-center text-sm">Log in</Link>
              <Link href="/signup" onClick={() => setOpen(false)} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 text-center text-sm font-medium text-primary-foreground">Sign up free <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          </div>
      )}
    </div>
  );
}
