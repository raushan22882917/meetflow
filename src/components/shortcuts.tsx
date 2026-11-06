"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const GO: Record<string, [string, string]> = { d: ["/dashboard", "Dashboard"], c: ["/calendar", "Calendar"], m: ["/meetings", "Meetings"], t: ["/tasks", "Tasks"], r: ["/review", "Review"], p: ["/projects", "Projects"], a: ["/ask", "Ask AI"], i: ["/inbox", "Inbox"], s: ["/settings", "Settings"] };

/** Global keyboard shortcuts: "g" then a letter jumps to a page, "/" opens search, "?" shows this list. Ignored while typing. */
export function Shortcuts() {
  const router = useRouter();
  const [help, setHelp] = useState(false);
  useEffect(() => {
    let armed = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "Escape") return setHelp(false);
      if (e.key === "?") { e.preventDefault(); return setHelp((h) => !h); }
      if (e.key === "/") { e.preventDefault(); return router.push("/search"); }
      if (e.key === "g") { armed = Date.now(); return; }
      if (armed && Date.now() - armed < 1200 && GO[e.key]) { armed = 0; router.push(GO[e.key][0]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  if (!help) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setHelp(false)}>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 text-sm shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-3 font-medium">Keyboard shortcuts</h2>
        <ul className="space-y-1.5">
          {Object.entries(GO).map(([k, [, label]]) => <li key={k} className="flex justify-between"><span>{label}</span><span className="font-mono text-xs text-muted-foreground">g then {k}</span></li>)}
          <li className="flex justify-between"><span>Search transcripts</span><span className="font-mono text-xs text-muted-foreground">/</span></li>
          <li className="flex justify-between"><span>AI assistant</span><span className="font-mono text-xs text-muted-foreground">⌘J</span></li>
          <li className="flex justify-between"><span>Command palette</span><span className="font-mono text-xs text-muted-foreground">⌘K</span></li>
          <li className="flex justify-between"><span>New task (on Tasks)</span><span className="font-mono text-xs text-muted-foreground">n</span></li>
          <li className="flex justify-between"><span>Undo task change</span><span className="font-mono text-xs text-muted-foreground">⌘Z</span></li>
          <li className="flex justify-between"><span>Next / previous open task</span><span className="font-mono text-xs text-muted-foreground">j / k</span></li>
          <li className="flex justify-between"><span>This help</span><span className="font-mono text-xs text-muted-foreground">?</span></li>
        </ul>
        <button onClick={() => setHelp(false)} className="mt-4 h-8 w-full rounded-md border border-border text-xs hover:bg-muted">Close</button>
      </div>
    </div>
  );
}
