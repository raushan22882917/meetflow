"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

export function MobileMenu({ links }: { links: [string, string][] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-md p-2 hover:bg-muted/60">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
      {open && (
        <div className="absolute inset-x-4 top-[4.5rem] rounded-2xl border border-border bg-background/95 p-3 shadow-2xl backdrop-blur">
          {links.map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted/60 hover:text-foreground">{label}</Link>)}
          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-3">
            <Link href="/login" className="rounded-md border border-border bg-muted/30 py-2 text-center text-sm">Log in</Link>
            <Link href="/signup" className="rounded-md bg-primary py-2 text-center text-sm font-medium text-primary-foreground">Sign up</Link>
          </div>
        </div>
      )}
    </div>
  );
}
