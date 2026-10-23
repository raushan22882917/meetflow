"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { TEMPLATES } from "@/lib/ai/templates";
import { Card, CardBody } from "@/components/ui/card";

const SAMPLE = `Priya: Okay, launch is next Friday. I'll finalize the pricing page by Wednesday.
Rahul: Sounds good. I will send the revised API docs to the partners tomorrow.
Priya: Rahul, please also check why the webhook retries are failing.
Rahul: Haan, main kal tak dekh lunga.
Anita: We decided to postpone the mobile release to next month.
Anita: Someone needs to talk to legal about the data retention wording.`;

export function NewMeetingForm({ section }: { section?: "join" | "past" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [text, setText] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const fd = new FormData(e.currentTarget);
    if (!(fd.get("file") as File)?.size) fd.delete("file");
    const r = await fetch("/api/meetings", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "Failed");
    router.push(`/meetings/${j.id}`);
  }

  return (
    <div className={section ? "space-y-4" : "max-w-3xl space-y-4"}>
    {section !== "past" && <Card>
      <CardBody>
        <form className="flex items-end gap-2" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          setBusy(true); setErr("");
          const r = await fetch("/api/meetings/bot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meetingUrl: fd.get("meetingUrl"), title: fd.get("btitle") || undefined }) });
          const j = await r.json(); setBusy(false);
          if (!r.ok) return setErr(j.error ?? "Failed");
          router.push(`/meetings/${j.id}`);
        }}>
          <div className="flex-1"><Label>Send the bot to a live meeting (Zoom / Meet / Teams link)</Label><Input name="meetingUrl" type="url" placeholder="https://meet.google.com/abc-defg-hij" required /></div>
          <div className="w-48"><Label>Title</Label><Input name="btitle" placeholder="Live meeting" /></div>
          <Button disabled={busy}>Join now</Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">The bot announces itself by name and posts a recording notice in the meeting chat.</p>
      </CardBody>
    </Card>}
    {section !== "join" && <Card>
      <CardBody>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Title</Label><Input name="title" required placeholder="Weekly product sync" /></div>
            <div><Label>Meeting type</Label><select name="type" defaultValue="general" className="h-10 w-full rounded-md border border-border bg-background px-2 text-sm">{Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          </div>
          <div>
            <div className="flex items-center justify-between"><Label>Paste transcript</Label><button type="button" className="text-xs font-medium text-brand hover:underline" onClick={() => setText(SAMPLE)}>Use sample</button></div>
            <Textarea name="transcript" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Speaker: what they said\n[02:15] Priya: I'll send the deck by Friday"} />
          </div>
          <div><Label>…or upload a file (.txt .vtt .srt, or audio/video up to 100MB)</Label><input type="file" name="file" accept=".txt,.vtt,.srt,audio/*,video/*" className="text-sm" /></div>
          {err && <p className="text-sm text-red-400">{err}</p>}
          <Button disabled={busy}>{busy ? "Processing…" : "Extract action items"}</Button>
        </form>
      </CardBody>
    </Card>}
    </div>
  );
}
