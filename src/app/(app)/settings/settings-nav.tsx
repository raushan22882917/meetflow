"use client";
import { useEffect, useState } from "react";

const SECTIONS: [string, string][] = [["services", "AI & services"], ["profile", "My profile"], ["reminders", "Reminders"], ["hours", "Hours"], ["extraction", "Extraction"], ["privacy", "Privacy & retention"], ["calendar-feed", "Calendar feed"], ["account", "Account & data"]];

/** Sticky section list for the settings page; highlights the section you're reading. */
export function SettingsNav() {
  const [active, setActive] = useState("services");
  useEffect(() => {
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!els.length || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => { const v = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) setActive(v.target.id); }, { rootMargin: "-80px 0px -60% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <nav aria-label="Settings sections" className="sticky top-20 hidden h-fit w-44 shrink-0 lg:block">
      <ul className="space-y-0.5 text-sm">
        {SECTIONS.map(([id, label]) => (
          <li key={id}><a href={`#${id}`} aria-current={active === id ? "true" : undefined} className={`block rounded-md px-2.5 py-1.5 transition-colors ${active === id ? "bg-brand/10 font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"}`}>{label}</a></li>
        ))}
      </ul>
    </nav>
  );
}
