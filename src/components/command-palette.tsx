"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, FolderKanban, ListTodo, Plus, Search, Sparkles, User, Video } from "lucide-react";
import { NAV, isGroup } from "./nav-config";

type Item = { id: string; label: string; hint?: string; href: string; icon: React.ComponentType<{ className?: string }>; group: string };
type Remote = { meetings: { id: string; title: string }[]; tasks: { id: string; title: string; meetingId: string | null }[]; projects: { id: string; name: string }[]; people: { id: string; name: string }[] };

const PAGES: Item[] = NAV.flatMap((n) => (isGroup(n) ? n.children.map((c) => ({ ...c, group: n.label })) : [{ ...n, group: "Go to" }])).map((p) => ({ id: p.href, label: p.label, href: p.href, icon: p.icon, group: p.group === "Go to" ? "Pages" : p.group }));
const ACTIONS: Item[] = [
  { id: "a-task", label: "New task", href: "/tasks?new=1", icon: Plus, group: "Actions" },
  { id: "a-meeting", label: "Add a meeting", href: "/calendar?add=schedule", icon: Plus, group: "Actions" },
  { id: "a-bot", label: "Send the bot to a meeting now", href: "/dashboard#join", icon: Video, group: "Actions" },
];

/** Cmd/Ctrl+K: jump to any page, create things, or find meetings, tasks, projects and people by name. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [remote, setRemote] = useState<Remote | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) { setQ(""); setSel(0); setRemote(null); setTimeout(() => input.current?.focus(), 20); } }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setRemote(null); return; }
    const t = setTimeout(async () => { const r = await fetch(`/api/palette?q=${encodeURIComponent(q.trim())}`).catch(() => null); if (r?.ok) setRemote(await r.json()); }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const local = [...ACTIONS, ...PAGES].filter((i) => !needle || i.label.toLowerCase().includes(needle) || i.group.toLowerCase().includes(needle));
    const found: Item[] = remote ? [
      ...remote.meetings.map((m) => ({ id: `m${m.id}`, label: m.title, href: `/meetings/${m.id}`, icon: Video, group: "Meetings" })),
      ...remote.tasks.map((t) => ({ id: `t${t.id}`, label: t.title, href: `/tasks?open=${t.id}`, icon: ListTodo, group: "Tasks" })),
      ...remote.projects.map((p) => ({ id: `p${p.id}`, label: p.name, href: `/tasks?project=${encodeURIComponent(p.name)}`, icon: FolderKanban, group: "Projects" })),
      ...remote.people.map((p) => ({ id: `u${p.id}`, label: p.name, href: `/tasks?owner=${p.id}`, icon: User, group: "People" })),
    ] : [];
    const ask: Item[] = needle.length > 2 ? [{ id: "ask", label: `Ask AI: “${q.trim()}”`, hint: "answers from your meetings", href: `/ask?q=${encodeURIComponent(q.trim())}`, icon: Sparkles, group: "Ask" }] : [];
    return [...found, ...local.slice(0, 8), ...ask];
  }, [q, remote]);

  useEffect(() => setSel(0), [q]);
  const go = useCallback((i?: Item) => {
    if (!i) return;
    onClose();
    if (i.id === "ask") window.dispatchEvent(new CustomEvent("app:ai", { detail: { question: q.trim() } })); // answer in the side panel, without leaving the page
    else router.push(i.href);
  }, [onClose, router, q]);
  if (!open) return null;

  let last = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette" onClick={onClose}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search meetings, tasks, people, or jump to a page…" aria-label="Search" className="h-12 flex-1 bg-transparent text-sm outline-none"
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === "Enter") go(items[sel]);
            }} />
          <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {items.map((it, i) => {
            const head = it.group !== last ? it.group : null;
            last = it.group;
            return (
              <li key={it.id} role="option" aria-selected={i === sel}>
                {head && <div className="eyebrow px-2.5 pb-1 pt-2">{head}</div>}
                <button onMouseEnter={() => setSel(i)} onClick={() => go(it)} className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm ${i === sel ? "bg-accent" : ""}`}>
                  <it.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 truncate">{it.label}</span>
                  {it.hint && <span className="text-xs text-muted-foreground">{it.hint}</span>}
                  {i === sel && <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />}
                </button>
              </li>
            );
          })}
          {!items.length && <li className="p-6 text-center text-sm text-muted-foreground">Nothing found. Try a different word.</li>}
        </ul>
      </div>
    </div>
  );
}
