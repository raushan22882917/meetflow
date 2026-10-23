"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { History, Pencil } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";

type Version = { id: string; content: string; createdAt: string };

/** Summary card: shows the executive summary and key points, lets members edit the notes, and keeps a restorable history. */
export function NotesPanel({ meetingId, summary, executiveSummary, keyPoints, canEdit, processing }: { meetingId: string; summary: string | null; executiveSummary: string | null; keyPoints: string[]; canEdit: boolean; processing: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(summary ?? "");
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(body: object) {
    setBusy(true);
    const r = await fetch(`/api/meetings/${meetingId}/notes`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) { setEditing(false); setVersions(null); router.refresh(); }
  }
  async function history() {
    if (versions) return setVersions(null);
    const r = await fetch(`/api/meetings/${meetingId}/notes?field=summary`);
    setVersions((await r.json()).versions ?? []);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Summary</CardTitle>
        <div className="flex gap-1 text-muted-foreground">
          <button onClick={history} aria-label="Version history" title="Version history" className="rounded-md p-1.5 hover:bg-muted hover:text-foreground"><History className="h-4 w-4" /></button>
          {canEdit && !processing && <button onClick={() => { setDraft(summary ?? ""); setEditing(!editing); }} aria-label="Edit notes" title="Edit notes" className="rounded-md p-1.5 hover:bg-muted hover:text-foreground"><Pencil className="h-4 w-4" /></button>}
        </div>
      </CardHeader>
      <CardBody className="space-y-3 text-sm">
        {processing ? <p>Extracting…</p> : (
          <>
            {executiveSummary && <p className="text-base leading-relaxed">{executiveSummary}</p>}
            {editing ? (
              <div className="space-y-2">
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={7} className="w-full rounded-md border border-border bg-background p-2 text-sm" />
                <div className="flex gap-2"><button disabled={busy} onClick={() => save({ field: "summary", content: draft })} className="h-8 rounded-md bg-primary px-3 text-xs text-primary-foreground">Save</button><button onClick={() => setEditing(false)} className="h-8 px-2 text-xs text-muted-foreground">Cancel</button></div>
              </div>
            ) : <p className="whitespace-pre-line">{summary ?? "—"}</p>}
            {keyPoints.length > 0 && (
              <div><div className="eyebrow mb-1">Key points</div><ul className="list-disc space-y-1 pl-5">{keyPoints.map((k) => <li key={k}>{k}</li>)}</ul></div>
            )}
          </>
        )}
        {versions && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="eyebrow">Earlier versions</div>
            {!versions.length && <p className="text-xs text-muted-foreground">No edits yet.</p>}
            {versions.map((v) => (
              <div key={v.id} className="rounded-md border border-border p-2 text-xs">
                <div className="mb-1 flex items-center justify-between text-muted-foreground"><span>{new Date(v.createdAt).toLocaleString()}</span>{canEdit && <button disabled={busy} onClick={() => save({ field: "summary", restore: v.id })} className="font-medium text-foreground hover:underline">Restore</button>}</div>
                <p className="whitespace-pre-line">{v.content}</p>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
