"use client";
import { useState } from "react";
import { Copy, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RecapActions({ meetingId, canSend }: { meetingId: string; canSend: boolean }) {
  const [msg, setMsg] = useState("");
  async function copy() {
    const r = await fetch(`/api/meetings/${meetingId}/recap`);
    if (!r.ok) return setMsg("Could not build the recap.");
    try { await navigator.clipboard.writeText((await r.json()).text); setMsg("Recap copied. Paste it into any email or chat."); } catch { setMsg("Copy was blocked by the browser."); }
  }
  async function email() {
    const r = await fetch(`/api/meetings/${meetingId}/recap`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    setMsg(r.ok ? "Recap emailed to you." : ((await r.json().catch(() => ({}))).error ?? "Could not send the email."));
  }
  return (
    <span className="flex items-center gap-2">
      <Button variant="outline" onClick={copy}><Copy className="mr-1.5 h-3.5 w-3.5" />Copy recap</Button>
      {canSend && <Button variant="outline" onClick={email}><Mail className="mr-1.5 h-3.5 w-3.5" />Email me</Button>}
      {msg && <span role="status" className="text-xs text-muted-foreground">{msg}</span>}
    </span>
  );
}
