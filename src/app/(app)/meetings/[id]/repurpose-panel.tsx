"use client";
import { useState } from "react";
import { Copy, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const AUD = [["team", "Team"], ["executives", "Executives"], ["client", "Client"], ["customer", "Customer"]];
const LANG = [["english", "English"], ["hindi", "Hindi"], ["hinglish", "Hinglish"], ["tamil", "Tamil"], ["tanglish", "Tanglish"], ["bengali", "Bengali"], ["marathi", "Marathi"], ["telugu", "Telugu"]];
const CH = [["email", "Email"], ["slack", "Slack"], ["whatsapp", "WhatsApp"], ["sms", "SMS"], ["voice", "Voice script"], ["tweet", "Post"]];

export function RepurposePanel({ meetingId }: { meetingId: string }) {
  const [v, setV] = useState({ audience: "team", language: "english", channel: "slack" });
  const [out, setOut] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true); setMsg(""); setOut("");
    const r = await fetch(`/api/meetings/${meetingId}/repurpose`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(v) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(j.error ?? "Could not rewrite the notes.");
    setOut(j.text);
  }
  const sel = (k: keyof typeof v, opts: string[][], label: string) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">{label}
      <select className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>
        {opts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
  return (
    <div className="space-y-3 rounded-lg border border-border p-4">
      <div><h3 className="text-sm font-medium">Rewrite for someone else</h3><p className="text-xs text-muted-foreground">Turn these notes into a message for another audience, language and channel. Nothing is sent.</p></div>
      <div className="flex flex-wrap items-end gap-3">
        {sel("audience", AUD, "Audience")}{sel("language", LANG, "Language")}{sel("channel", CH, "Channel")}
        <Button onClick={run} disabled={busy}><Wand2 className="mr-1.5 h-3.5 w-3.5" />{busy ? "Writing..." : "Write it"}</Button>
      </div>
      {msg && <p role="status" className="text-xs text-destructive">{msg}</p>}
      {out && (
        <div className="space-y-2">
          <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{out}</pre>
          <Button variant="outline" onClick={() => navigator.clipboard.writeText(out).then(() => setMsg("Copied."))}><Copy className="mr-1.5 h-3.5 w-3.5" />Copy</Button>
        </div>
      )}
    </div>
  );
}
