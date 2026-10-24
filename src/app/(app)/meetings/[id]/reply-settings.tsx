"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ReplyControls, replyToApi, type Reply } from "@/components/reply-controls";
import { toast } from "@/lib/toast";

/** Change how the bot replies in the chat, before the meeting or while it is running (changes apply to the next question, even while the bot is in the call). */
export function ReplySettings({ id, initial }: { id: string; initial: Reply }) {
  const [v, setV] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await fetch(`/api/meetings/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(replyToApi(v)) });
    setBusy(false);
    if (r.ok) { setDirty(false); toast("Reply settings saved"); } else toast("Could not save", "error");
  }
  return (
    <div className="mb-4 space-y-2">
      <ReplyControls value={v} onChange={(x) => { setV(x); setDirty(true); }} />
      {dirty && <Button size="sm" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save reply settings"}</Button>}
    </div>
  );
}
