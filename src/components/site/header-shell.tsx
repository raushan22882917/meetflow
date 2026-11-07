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
    <header className={cn("sticky top-0 z-30 border-b transition-colors duration-300", scrolled ? "border-white/[0.06] bg-[#0b0b0b]/80 backdrop-blur-xl" : "border-transparent")}>
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">{children}</div>
    </header>
  );
}

/** Desktop links with an active state for the current page. */
export function NavLinks({ links }: { links: [string, string][] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 text-sm md:flex">
      {links.map(([href, label]) => {
        const active = !href.includes("#") && (path === href || path.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("px-3 py-1.5 transition-colors", active ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
