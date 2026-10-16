"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function BotToggle({ id, enabled, disabled }: { id: string; enabled: boolean; disabled?: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [err, setErr] = useState("");
  async function flip() {
    const next = !on;
    setOn(next);
    setErr("");
    const r = await fetch(`/api/meetings/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ botEnabled: next }) });
    if (!r.ok) { setOn(!next); setErr((await r.json()).error ?? "Failed"); }
    router.refresh();
  }
  return (
    <div className="flex items-center gap-2">
      {err && <span className="text-xs text-red-400">{err}</span>}
      <button role="switch" aria-checked={on} disabled={disabled} onClick={flip} className={`h-6 w-11 rounded-full transition-colors ${on ? "bg-primary" : "bg-muted-foreground/30"}`}>
        <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}
