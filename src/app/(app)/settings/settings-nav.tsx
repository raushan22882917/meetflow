"use client";
import { useEffect, useState } from "react";
import { CalendarRange, Clock, Cpu, Database, Bell, ScanText, ShieldCheck, User } from "lucide-react";

const ICONS: Record<string, typeof Cpu> = { services: Cpu, profile: User, reminders: Bell, hours: Clock, extraction: ScanText, privacy: ShieldCheck, "calendar-feed": CalendarRange, account: Database };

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
    <nav aria-label="Settings sections" className="sticky top-6 hidden h-fit w-52 shrink-0 lg:block">
      <p className="eyebrow mb-3 px-3">On this page</p>
      <ul className="space-y-0.5 text-sm">
        {SECTIONS.map(([id, label]) => {
          const Icon = ICONS[id] ?? Cpu;
          const on = active === id;
          return (
            <li key={id}><a href={`#${id}`} aria-current={on ? "true" : undefined} className={`relative flex items-center gap-2.5 rounded-lg px-3 py-1.5 transition-colors ${on ? "bg-white/[0.07] font-medium text-foreground" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"}`}>
              {on && <span className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-foreground" aria-hidden />}
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />{label}
            </a></li>
          );
        })}
      </ul>
    </nav>
  );
}
