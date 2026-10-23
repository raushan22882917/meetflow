"use client";
import { useRouter } from "next/navigation";
import { TEMPLATES } from "@/lib/ai/templates";

/** Changing the meeting type changes the summary template; extraction is re-run so the notes follow it. */
export function TemplatePicker({ meetingId, type, canEdit, hasTranscript }: { meetingId: string; type: string; canEdit: boolean; hasTranscript: boolean }) {
  const router = useRouter();
  return (
    <select disabled={!canEdit} value={type in TEMPLATES ? type : "general"} aria-label="Summary template" className="h-9 rounded-md border border-border bg-background px-2 text-xs"
      onChange={async (e) => {
        await fetch(`/api/meetings/${meetingId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: e.target.value }) });
        if (hasTranscript) await fetch(`/api/meetings/${meetingId}/reprocess`, { method: "POST" });
        router.refresh();
      }}>
      {Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
    </select>
  );
}
