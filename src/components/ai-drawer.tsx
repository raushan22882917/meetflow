"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { AskChat } from "@/app/(app)/ask/ask-chat";

/** Right-hand AI assistant available on every page. Opens from the top bar, Cmd/Ctrl+J, or the command palette. On a meeting page it can focus on that meeting. */
export function AiDrawer() {
  const path = usePathname();
  const meetingId = path.match(/^\/meetings\/([^/]+)/)?.[1];
  const onMeeting = !!meetingId && meetingId !== "new";
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"meeting" | "all">("all");
  const [seed, setSeed] = useState<{ q: string; n: number } | undefined>();

  useEffect(() => {
    const on = (e: Event) => { const q = (e as CustomEvent<{ question?: string }>).detail?.question; setOpen(true); if (q) setSeed({ q, n: Date.now() }); };
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("app:ai", on);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("app:ai", on); window.removeEventListener("keydown", key); };
  }, []);
  // Default the focus to the meeting you're looking at, and back to everything elsewhere.
  useEffect(() => setScope(onMeeting ? "meeting" : "all"), [onMeeting, meetingId]);

  if (!open) return null;
  const scoped = onMeeting && scope === "meeting";
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
      <aside role="complementary" aria-label="AI assistant" className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4 text-brand" aria-hidden />Ask AI</div>
          <div className="flex items-center gap-2">
            {onMeeting && (
              <div className="flex rounded-md border border-border p-0.5 text-xs" role="group" aria-label="What to ask about">
                {(["meeting", "all"] as const).map((k) => <button key={k} aria-pressed={scope === k} onClick={() => setScope(k)} className={`rounded px-2 py-1 ${scope === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{k === "meeting" ? "This meeting" : "All meetings"}</button>)}
              </div>
            )}
            <button onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <AskChat key={`${scoped ? meetingId : "all"}-${seed?.n ?? 0}`} compact meetingId={scoped ? meetingId : undefined} meetingTitle={scoped ? "this meeting" : undefined} initialQuestion={seed?.q} />
        </div>
      </aside>
    </>
  );
}
