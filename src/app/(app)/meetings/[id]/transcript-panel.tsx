"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Download, ListOrdered, Pencil, RefreshCw, Sparkles, X } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { clock } from "@/lib/transcript-export";

type Seg = { idx: number; speaker: string; text: string; start: number };
const COLORS = ["text-purple-300", "text-emerald-400", "text-sky-300", "text-red-300", "text-amber-300"];

type Chapter = { title: string; start: number };

export function TranscriptPanel({ meetingId, segs, canEdit, query, chapters = [], canMakeChapters = false }: { meetingId: string; segs: Seg[]; canEdit: boolean; query?: string; chapters?: Chapter[]; canMakeChapters?: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  const [making, setMaking] = useState(false);
  const chapterAt = new Map(chapters.map((c, i) => [c.start, i]));
  const jump = (start: number) => document.getElementById(`t${Math.floor(start)}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  async function makeChapters() {
    setMaking(true);
    const r = await fetch(`/api/meetings/${meetingId}/chapters`, { method: "POST" });
    setMaking(false);
    if (!r.ok) return setMsg((await r.json().catch(() => ({}))).error ?? "Could not create chapters. Try again.");
    router.refresh();
  }
  const speakers = [...new Set(segs.map((s) => s.speaker))];
  const q = query?.toLowerCase();
  const shown = q ? segs.filter((s) => s.text.toLowerCase().includes(q) || s.speaker.toLowerCase().includes(q)) : segs;

  async function patch(body: unknown, ok: string) {
    const r = await fetch(`/api/meetings/${meetingId}/transcript`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setMsg(r.ok ? ok : "Could not save that change.");
    if (r.ok) router.refresh();
  }
  async function rename(from: string) {
    const to = prompt(`Rename "${from}" to:`, from)?.trim();
    if (to && to !== from) await patch({ renameSpeaker: { from, to } }, `Renamed ${from} to ${to}. Use "Re-run extraction" so tasks use the new name.`);
  }

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Transcript</CardTitle>
        <div className="flex items-center gap-2">
          <form><input name="q" defaultValue={query} placeholder="Search…" className="h-8 w-32 rounded-md border border-border px-2 text-xs" /></form>
          {segs.length > 0 && (
            <details className="relative">
              <summary className="flex h-8 cursor-pointer list-none items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-muted"><Download className="h-3.5 w-3.5" />Export</summary>
              <div className="absolute right-0 z-10 mt-1 w-36 overflow-hidden rounded-md border border-border bg-card text-xs shadow-lg">
                {(["txt", "md", "docx", "srt", "vtt", "json"] as const).map((f) => <a key={f} href={`/api/meetings/${meetingId}/export?format=${f}`} className="block px-3 py-1.5 hover:bg-muted">{{ txt: "Text (.txt)", md: "Markdown (.md)", docx: "Word (.docx)", srt: "Subtitles (.srt)", vtt: "Subtitles (.vtt)", json: "JSON" }[f]}</a>)}
              </div>
            </details>
          )}
        </div>
      </CardHeader>
      <CardBody className="max-h-[70vh] space-y-3 overflow-auto text-sm">
        {msg && <p role="status" className="rounded-md bg-muted px-3 py-2 text-xs">{msg}</p>}
        {!q && segs.length > 0 && (chapters.length > 0 ? (
          <nav aria-label="Chapters" className="sticky top-0 z-10 -mx-1 rounded-xl border border-border bg-card/95 p-2 backdrop-blur">
            <p className="flex items-center gap-1.5 px-1.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"><ListOrdered className="h-3.5 w-3.5" />Chapters</p>
            <ol className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
              {chapters.map((c, i) => (
                <li key={c.start} className="shrink-0">
                  <button type="button" onClick={() => jump(c.start)} className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-left text-xs transition-colors hover:border-foreground/20 hover:bg-muted">
                    <span className="font-mono text-[10px] text-muted-foreground">{i + 1}</span>
                    <span className="max-w-[14rem] truncate font-medium">{c.title}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{clock(c.start)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        ) : canMakeChapters && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><ListOrdered className="h-3.5 w-3.5" />Split this transcript into topics you can jump to.</span>
            <button type="button" onClick={makeChapters} disabled={making} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 font-medium text-foreground hover:bg-muted disabled:opacity-60">
              {making ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{making ? "Creating…" : "Create chapters"}
            </button>
          </div>
        ))}
        {shown.map((s) => (
          <div key={s.idx} id={`t${Math.floor(s.start)}`} className="group scroll-mt-28">
            {!q && chapterAt.has(s.start) && (
              <h3 className="mb-3 mt-2 flex items-center gap-2 border-t border-border pt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground first:mt-0 first:border-0 first:pt-0">
                <span className="grid h-5 w-5 place-items-center rounded-md bg-muted font-mono text-[10px] text-foreground">{chapterAt.get(s.start)! + 1}</span>
                <span className="text-foreground normal-case tracking-normal text-sm">{chapters[chapterAt.get(s.start)!].title}</span>
                <span className="font-mono font-normal normal-case">{clock(s.start)}</span>
              </h3>
            )}
            <button disabled={!canEdit} onClick={() => rename(s.speaker)} title={canEdit ? "Rename speaker" : undefined} className={`font-semibold ${COLORS[speakers.indexOf(s.speaker) % COLORS.length]} ${canEdit ? "hover:underline" : ""}`}>{s.speaker}</button>{" "}
            <span className="text-xs text-muted-foreground">{clock(s.start)}</span>
            {canEdit && <button aria-label="Highlight this moment" title="Highlight this moment" onClick={async () => { const r = await fetch("/api/comments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meetingId, kind: "highlight", at: s.start, body: s.text.slice(0, 300) }) }); setMsg(r.ok ? "Highlighted. Find it under Discussion." : "Could not highlight."); if (r.ok) window.dispatchEvent(new Event("comments:changed")); }} className="ml-2 hidden text-muted-foreground hover:text-amber-300 group-hover:inline"><Bookmark className="inline h-3 w-3" /></button>}
            {canEdit && editing !== s.idx && <button aria-label="Edit line" onClick={() => { setEditing(s.idx); setDraft(s.text); }} className="ml-2 hidden text-muted-foreground hover:text-foreground group-hover:inline"><Pencil className="inline h-3 w-3" /></button>}
            {editing === s.idx ? (
              <div className="mt-1 flex gap-1">
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} className="w-full rounded-md border border-border bg-background p-2 text-sm" autoFocus />
                <div className="flex flex-col gap-1">
                  <button aria-label="Save" onClick={async () => { await patch({ edits: [{ idx: s.idx, text: draft }] }, "Saved. Use \"Re-run extraction\" to refresh tasks."); setEditing(null); }} className="rounded-md bg-emerald-500/20 p-1.5 text-emerald-300"><Check className="h-3.5 w-3.5" /></button>
                  <button aria-label="Cancel" onClick={() => setEditing(null)} className="rounded-md bg-muted p-1.5"><X className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            ) : <p>{s.text}</p>}
          </div>
        ))}
        {!segs.length && <p className="text-muted-foreground">Nothing here yet.</p>}
        {segs.length > 0 && !shown.length && <p className="text-muted-foreground">No matches.</p>}
      </CardBody>
    </Card>
  );
}
