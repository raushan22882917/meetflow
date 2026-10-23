"use client";
import { useState } from "react";
import { Copy, Sparkles } from "lucide-react";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function DigestView() {
  const [days, setDays] = useState(7);
  const [out, setOut] = useState<{ digest: string; meetings: number; usedAi: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run() {
    setBusy(true); setErr("");
    const r = await fetch("/api/digest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ days }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "Could not build the digest.");
    setOut(j);
  }
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period" className="h-9 rounded-md border border-border bg-background px-2 text-sm">
          {[[1, "Today"], [7, "Last 7 days"], [14, "Last 14 days"], [30, "Last 30 days"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button onClick={run} disabled={busy}><Sparkles className="mr-1.5 h-4 w-4" />{busy ? "Writing…" : "Build digest"}</Button>
      </div>
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      {out && (
        <Card><CardBody className="space-y-3 text-sm">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{out.meetings} meeting{out.meetings === 1 ? "" : "s"}{out.usedAi ? "" : " (AI unavailable, showing the raw summaries)"}</span>
            <button onClick={() => navigator.clipboard.writeText(out.digest)} className="flex items-center gap-1 hover:text-foreground"><Copy className="h-3.5 w-3.5" />Copy</button></div>
          <p className="whitespace-pre-line leading-relaxed">{out.digest}</p>
        </CardBody></Card>
      )}
    </div>
  );
}
