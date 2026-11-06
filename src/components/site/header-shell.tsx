"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Sticky bar that tightens and gains a blurred surface once the page scrolls. */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={cn("sticky top-0 z-30 px-3 transition-[padding] duration-300 sm:px-4", scrolled ? "pt-2" : "pt-4")}>
      <div
        className={cn(
          "relative mx-auto flex max-w-5xl items-center justify-between rounded-2xl border px-3 py-2 transition-all duration-300 sm:px-4",
          scrolled ? "border-white/10 bg-background/85 shadow-[0_10px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur-xl" : "border-transparent bg-transparent",
        )}
      >
        {children}
      </div>
    </header>
  );
}

/** Desktop links with an active state for the current page. */
export function NavLinks({ links }: { links: [string, string][] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center rounded-full border border-white/[0.08] bg-white/[0.03] p-1 text-sm md:flex">
      {links.map(([href, label]) => {
        const active = !href.includes("#") && (path === href || path.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-full px-3.5 py-1.5 transition-colors", active ? "bg-white/10 text-foreground" : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground")}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
