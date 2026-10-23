"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Download, Pencil, X } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { clock } from "@/lib/transcript-export";

type Seg = { idx: number; speaker: string; text: string; start: number };
const COLORS = ["text-purple-300", "text-emerald-400", "text-sky-300", "text-red-300", "text-amber-300"];

export function TranscriptPanel({ meetingId, segs, canEdit, query }: { meetingId: string; segs: Seg[]; canEdit: boolean; query?: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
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
        {shown.map((s) => (
          <div key={s.idx} id={`t${Math.floor(s.start)}`} className="group scroll-mt-24">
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
