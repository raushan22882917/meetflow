"use client";
import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/** Code block with a language label and a copy button. */
export function CodeBlock({ children, lang = "bash", title }: { children: string; lang?: string; title?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(children); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="group my-4 overflow-hidden rounded-xl border border-border bg-[hsl(0_0%_5%)]">
      <div className="flex items-center justify-between border-b border-border bg-white/[0.02] px-4 py-2">
        <span className="font-mono text-[11px] text-muted-foreground">{title ?? lang}</span>
        <button type="button" onClick={copy} aria-label="Copy code" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground">
          {copied ? <><Check className="h-3.5 w-3.5 text-emerald-400" />Copied</> : <><Copy className="h-3.5 w-3.5" />Copy</>}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-foreground/90"><code>{children}</code></pre>
    </div>
  );
}

function useActive(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  const key = ids.join("|");
  useEffect(() => {
    const list = key.split("|");
    const update = () => {
      let cur = list[0];
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) cur = id;
      }
      // At the very bottom, the last section wins even if its heading never reaches the top.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = list[list.length - 1];
      setActive(cur);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [key]);
  return active;
}

/** Sidebar on desktop; a sticky, horizontally scrolling chip row on phones. Highlights the section in view. */
export function DocsNav({ items }: { items: [string, string][] }) {
  const ids = items.map(([id]) => id);
  const active = useActive(ids);
  return (
      <nav aria-label="Docs sections" className="space-y-0.5 text-sm">
        {items.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={active === id ? "location" : undefined}
            className={cn("relative block rounded-lg px-3 py-1.5 transition-colors", active === id ? "bg-white/[0.07] font-medium text-foreground" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground")}>
            {active === id && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-foreground" aria-hidden />}
            {label}
          </a>
        ))}
      </nav>
  );
}

export function DocsChips({ items }: { items: [string, string][] }) {
  const ids = items.map(([id]) => id);
  const active = useActive(ids);
  return (
    <nav aria-label="Docs sections" className="sticky top-[4.25rem] z-20 -mx-4 mb-2 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-xl lg:hidden">
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map(([id, label]) => (
          <a key={id} href={`#${id}`} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs transition-colors", active === id ? "border-white/20 bg-white/10 text-foreground" : "border-border text-muted-foreground")}>{label}</a>
        ))}
      </div>
    </nav>
  );
}
