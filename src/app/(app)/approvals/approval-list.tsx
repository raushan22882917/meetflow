"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";

type Row = { id: string; summary: string; reasons: string[]; requester: string; at: string; own: boolean };

export function ApprovalList({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(id: string, decision: "approve" | "reject") {
    setBusy(id);
    setError(null);
    const r = await fetch("/api/gemini/approvals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, decision }) });
    setBusy(null);
    if (!r.ok) return setError((await r.json().catch(() => ({}))).error ?? "Could not save the decision");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      {rows.map((r) => (
        <Card key={r.id} className="space-y-2 p-4 text-sm">
          <p className="font-medium">{r.summary}</p>
          <ul className="list-disc pl-5 text-muted-foreground">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="text-xs text-muted-foreground">Asked by {r.requester} · {new Date(r.at).toLocaleString()}</p>
          {r.own ? (
            <p className="text-xs text-muted-foreground">This is your own request. Another admin has to decide it.</p>
          ) : (
            <div className="flex gap-2">
              <button type="button" disabled={busy === r.id} onClick={() => decide(r.id, "approve")} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50">Approve</button>
              <button type="button" disabled={busy === r.id} onClick={() => decide(r.id, "reject")} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-50">Reject</button>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
