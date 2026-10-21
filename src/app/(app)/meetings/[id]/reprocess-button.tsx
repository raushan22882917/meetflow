"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ReprocessButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="outline" disabled={busy} onClick={async () => { setBusy(true); await fetch(`/api/meetings/${id}/reprocess`, { method: "POST" }); setBusy(false); router.refresh(); }}>
      {busy ? "Starting…" : label}
    </Button>
  );
}
