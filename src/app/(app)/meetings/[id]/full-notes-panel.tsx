"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, RefreshCw, Sparkles } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

export type Notes = { sections: { heading: string; points: string[] }[]; next_steps: string[]; generatedAt?: string };

const asText = (n: Notes) => [...n.sections.map((s) => `${s.heading}\n${s.points.map((p) => `- ${p}`).join("\n")}`), n.next_steps.length ? `Next steps\n${n.next_steps.map((p) => `- ${p}`).join("\n")}` : ""].filter(Boolean).join("\n\n");

/** Detailed notes by topic. Written by AI the first time you ask (so meetings you never open cost nothing), then stored. */
export function FullNotesPanel({ meetingId, notes, canGenerate, hasTranscript }: { meetingId: string; notes: Notes | null; canGenerate: boolean; hasTranscript: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true);
    const r = await fetch(`/api/meetings/${meetingId}/full-notes`, { method: "POST" });
    setBusy(false);
    if (!r.ok) return toast((await r.json().catch(() => ({}))).error ?? "Could not write the notes. Try again.", "error");
    toast("Full notes are ready");
    router.refresh();
  }
  if (!notes)
    return (
      <Card><CardBody className="flex flex-col items-center gap-3 py-12 text-center">
        <Sparkles className="h-6 w-6 text-brand" aria-hidden />
        <h2 className="font-medium">Full notes</h2>
        <p className="max-w-md text-sm text-muted-foreground">{hasTranscript ? "Detailed notes grouped by topic, with who said what and the numbers discussed. They take about 20 seconds to write." : "Full notes appear once the meeting has a transcript."}</p>
        {hasTranscript && canGenerate && <Button onClick={generate} disabled={busy}>{busy ? "Writing notes…" : "Write full notes"}</Button>}
      </CardBody></Card>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Full notes</CardTitle>
        <div className="flex items-center gap-1 text-muted-foreground">
          <button aria-label="Copy notes" title="Copy" className="rounded-md p-1.5 hover:bg-muted hover:text-foreground" onClick={async () => { try { await navigator.clipboard.writeText(asText(notes)); toast("Notes copied"); } catch { toast("Copy was blocked by the browser", "error"); } }}><Copy className="h-4 w-4" /></button>
          {canGenerate && <button aria-label="Write again" title="Write again" disabled={busy} className="rounded-md p-1.5 hover:bg-muted hover:text-foreground disabled:opacity-40" onClick={generate}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /></button>}
        </div>
      </CardHeader>
      <CardBody className="space-y-6 text-sm">
        {notes.sections.map((s) => (
          <section key={s.heading}>
            <h3 className="mb-2 font-display text-lg">{s.heading}</h3>
            <ul className="list-disc space-y-1.5 pl-5">{s.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </section>
        ))}
        {notes.next_steps.length > 0 && (
          <section className="rounded-lg border border-border bg-muted/30 p-4">
            <h3 className="mb-2 font-display text-lg">Next steps</h3>
            <ul className="list-disc space-y-1.5 pl-5">{notes.next_steps.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </section>
        )}
        {notes.generatedAt && <p className="text-xs text-muted-foreground">Written by AI from the transcript on {new Date(notes.generatedAt).toLocaleString()}. Check anything important against the transcript.</p>}
      </CardBody>
    </Card>
  );
}
