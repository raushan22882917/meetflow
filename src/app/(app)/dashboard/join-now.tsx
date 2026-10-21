"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/** Paste a Meet/Zoom/Teams link for a meeting that isn't on the calendar: the bot joins right away. */
export function JoinNow() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/meetings/bot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meetingUrl: url.trim() }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "Could not send the bot to that link.");
    router.push(`/meetings/${j.id}`);
  }
  return (
    <form onSubmit={go} className="mb-5 flex flex-col gap-2 rounded-xl border border-border bg-card/50 p-3 sm:flex-row sm:items-center">
      <span className="flex items-center gap-2 text-sm font-medium"><Bot className="h-4 w-4" aria-hidden />Join a meeting now</span>
      <Input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste a Google Meet, Zoom or Teams link" className="flex-1" />
      <Button disabled={busy || !url.trim()}>{busy ? "Sending…" : "Send bot"}</Button>
      {err && <p className="text-xs text-red-400 sm:basis-full">{err}</p>}
    </form>
  );
}
