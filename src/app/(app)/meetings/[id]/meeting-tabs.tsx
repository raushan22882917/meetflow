"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { FileText, ListChecks, ScrollText } from "lucide-react";

export type TabKey = "quick" | "full" | "transcript";
const ICON = { quick: ListChecks, full: FileText, transcript: ScrollText } as const;

/** Quick notes / Full notes / Transcript. All three panels are rendered by the server; this only shows one at a time. */
export function MeetingTabs({ tabs, panels, initial }: { tabs: { key: TabKey; label: string; hint?: string }[]; panels: Record<TabKey, React.ReactNode>; initial: TabKey }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const fromUrl = sp.get("tab") as TabKey | null;
  const [tab, setTab] = useState<TabKey>(fromUrl && tabs.some((t) => t.key === fromUrl) ? fromUrl : initial);

  function pick(k: TabKey) {
    setTab(k);
    const p = new URLSearchParams(sp.toString());
    p.set("tab", k);
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  }
  // Jumping to a transcript moment (?t=65#t65) opens the transcript tab and scrolls to the line once it is visible.
  useEffect(() => {
    if (location.hash.startsWith("#t")) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" }), 150);
  }, []);

  return (
    <div>
      <div role="tablist" aria-label="Meeting views" className="mb-5 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => {
          const Icon = ICON[t.key];
          const on = tab === t.key;
          return (
            <button key={t.key} role="tab" id={`tab-${t.key}`} aria-selected={on} aria-controls={`panel-${t.key}`} onClick={() => pick(t.key)}
              className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm transition-colors ${on ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              <Icon className="h-4 w-4" aria-hidden />{t.label}{t.hint && <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{t.hint}</span>}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => <div key={t.key} role="tabpanel" id={`panel-${t.key}`} aria-labelledby={`tab-${t.key}`} hidden={tab !== t.key}>{panels[t.key]}</div>)}
    </div>
  );
}
