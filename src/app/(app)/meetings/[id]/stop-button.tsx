"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function StopButton({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  async function stop() {
    setState("busy");
    const r = await fetch(`/api/meetings/${id}/stop`, { method: "POST" });
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error ?? "Failed"); setState("idle"); return; }
    setState("sent");
    router.refresh();
  }
  return (
    <div className="flex items-center gap-2">
      {err && <span className="text-xs text-red-400">{err}</span>}
      <Button variant="destructive" disabled={state !== "idle"} onClick={stop}>{state === "sent" ? "Stopping… processing next" : state === "busy" ? "Stopping…" : "Stop recording & process"}</Button>
    </div>
  );
}
