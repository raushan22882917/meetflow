"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Copy, Download, RefreshCw, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BlockEditor } from "@/components/block-editor";
import { blocksToMarkdown, EMPTY_PAGE_BLOCK, sectionsToBlocks, type Block } from "@/lib/blocks";
import { toast } from "@/lib/toast";

export type Notes = { sections: { heading: string; points: string[] }[]; next_steps: string[]; generatedAt?: string; blocks?: Block[]; editedAt?: string };
type Version = { id: string; createdAt: string; by: string; blocks: number };

/** Full notes as a Notion-style page: type "/" for blocks, drag to reorder, autosaves. The AI writes the first draft on request (so meetings you never open cost nothing). */
export function FullNotesPanel({ meetingId, title, notes, canGenerate, canEdit, hasTranscript }: { meetingId: string; title: string; notes: Notes | null; canGenerate: boolean; canEdit: boolean; hasTranscript: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"saved" | "dirty" | "saving" | "error" | "conflict">("saved");
  const [gen, setGen] = useState(0); // remounts the editor after an AI rewrite or a restore
  const [showHistory, setShowHistory] = useState(false);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const base = useRef<string | null>(notes?.editedAt ?? null);
  const latest = useRef<Block[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const initial = notes?.blocks?.length ? notes.blocks : notes ? sectionsToBlocks(notes) : [EMPTY_PAGE_BLOCK()];
  const isBlank = !notes?.blocks?.length && !notes?.sections?.length;

  const save = useCallback(async () => {
    const blocks = latest.current; if (!blocks || !canEdit) return;
    setState("saving");
    try {
      const r = await fetch(`/api/meetings/${meetingId}/full-notes`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ blocks, base: base.current }), keepalive: true });
      if (r.status === 409) return setState("conflict");
      if (!r.ok) throw new Error();
      base.current = (await r.json()).editedAt;
      setState(latest.current === blocks ? "saved" : "dirty");
      if (latest.current !== blocks) timer.current = setTimeout(save, 800);
    } catch {
      setState("error");
      timer.current = setTimeout(save, 5000);
    }
  }, [meetingId, canEdit]);

  const onChange = useCallback((b: Block[]) => { latest.current = b; setState("dirty"); clearTimeout(timer.current); timer.current = setTimeout(save, 1200); }, [save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (state === "dirty" || state === "saving") { e.preventDefault(); e.returnValue = ""; } };
    const hide = () => { if (document.visibilityState === "hidden" && state === "dirty") { clearTimeout(timer.current); void save(); } };
    window.addEventListener("beforeunload", warn); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("visibilitychange", hide); };
  }, [state, save]);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function generate() {
    if (!isBlank && !window.confirm("Write the notes again? This replaces the page. The current version stays in History.")) return;
    // Drop any pending autosave of the old page so it can't overwrite the new draft.
    clearTimeout(timer.current); latest.current = null; setState("saved");
    setBusy(true);
    const r = await fetch(`/api/meetings/${meetingId}/full-notes`, { method: "POST" });
    setBusy(false);
    if (!r.ok) return toast((await r.json().catch(() => ({}))).error ?? "Could not write the notes. Try again.", "error");
    toast("Full notes are ready");
    router.refresh();
  }
  const md = () => `# ${title}\n\n${blocksToMarkdown(latest.current ?? initial)}`;
  async function openHistory() {
    setShowHistory((v) => !v);
    if (!versions) { const r = await fetch(`/api/meetings/${meetingId}/full-notes/versions`); setVersions(r.ok ? (await r.json()).versions : []); }
  }
  async function restore(v: Version) {
    if (!window.confirm("Restore this version? Your current page is saved to History first.")) return;
    const r = await fetch(`/api/meetings/${meetingId}/full-notes/versions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ versionId: v.id }) });
    if (!r.ok) return toast("Could not restore it", "error");
    toast("Version restored");
    router.refresh();
    setTimeout(() => location.reload(), 300);
  }

  const status = { saved: "Saved", dirty: "Editing…", saving: "Saving…", error: "Offline, retrying…", conflict: "Not saved" }[state];
  return (
    <Card className="overflow-visible">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-3 text-sm"><span className="font-medium">Full notes</span><span className={`text-xs ${state === "error" || state === "conflict" ? "text-amber-400" : "text-muted-foreground"}`}>{canEdit ? status : "View only"}</span></div>
        <div className="relative flex items-center gap-1 text-muted-foreground">
          {canGenerate && hasTranscript && <Button size="sm" variant="outline" onClick={generate} disabled={busy}>{busy ? <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}{busy ? "Writing…" : isBlank ? "Write with AI" : "Rewrite with AI"}</Button>}
          <button aria-label="Copy as markdown" title="Copy as markdown" className="rounded-md p-2 hover:bg-muted hover:text-foreground" onClick={async () => { try { await navigator.clipboard.writeText(md()); toast("Copied as markdown"); } catch { toast("Copy was blocked by the browser", "error"); } }}><Copy className="h-4 w-4" /></button>
          <button aria-label="Download .md" title="Download .md" className="rounded-md p-2 hover:bg-muted hover:text-foreground" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([md()], { type: "text/markdown" })); a.download = `${title.replace(/[^\w]+/g, "-").slice(0, 60) || "notes"}.md`; a.click(); URL.revokeObjectURL(a.href); }}><Download className="h-4 w-4" /></button>
          <button aria-label="Version history" title="Version history" className="rounded-md p-2 hover:bg-muted hover:text-foreground" onClick={openHistory}><Clock className="h-4 w-4" /></button>
          {showHistory && (
            <div className="absolute right-0 top-11 z-40 w-72 rounded-lg border border-border bg-card p-1 text-sm shadow-xl">
              <div className="px-2 py-1 text-xs text-muted-foreground">Version history</div>
              {!versions ? <div className="px-2 py-3 text-muted-foreground">Loading…</div> : versions.length === 0 ? <div className="px-2 py-3 text-muted-foreground">No earlier versions yet. One is kept every 10 minutes of editing, and before each AI rewrite.</div> : (
                <div className="max-h-64 overflow-auto">{versions.map((v) => <button key={v.id} className="flex w-full flex-col rounded px-2 py-1.5 text-left hover:bg-muted" onClick={() => restore(v)}><span>{new Date(v.createdAt).toLocaleString()}</span><span className="text-xs text-muted-foreground">{v.by} · {v.blocks} blocks · click to restore</span></button>)}</div>
              )}
            </div>
          )}
        </div>
      </div>
      {state === "conflict" && <p className="border-b border-amber-400/20 bg-amber-400/10 px-4 py-2 text-sm text-amber-300">Someone else edited these notes, so your latest changes were not saved. <button className="underline" onClick={() => location.reload()}>Reload to see theirs</button>. Copy your text first if you need it.</p>}
      {isBlank && hasTranscript && canGenerate && <div className="flex items-center gap-2 border-b border-border bg-muted/20 px-4 py-2.5 text-sm text-muted-foreground"><Sparkles className="h-4 w-4 text-brand" />Start typing, or let the AI write a first draft from the transcript (about 20 seconds).</div>}
      <div className="mx-auto max-w-[760px] px-4 pb-10 pt-8 sm:pl-16 sm:pr-8">
        <h2 className="mb-4 text-[34px] font-bold leading-[1.2]">{title}</h2>
        <BlockEditor key={`${gen}-${notes?.generatedAt ?? ""}`} initial={initial} readOnly={!canEdit} onChange={onChange} saveState={status} />
        {!!notes?.generatedAt && !notes.editedAt && <p className="mt-2 text-xs text-muted-foreground">Written by AI from the transcript on {new Date(notes.generatedAt).toLocaleString()}. Check anything important against the transcript.</p>}
      </div>
    </Card>
  );
}
