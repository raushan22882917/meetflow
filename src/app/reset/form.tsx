"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function ResetForm({ email, token }: { email: string; token: string }) {
  const [pw, setPw] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");
  if (!email || !token) return <p className="text-sm">This link is incomplete. <Link className="text-primary" href="/forgot">Request a new one</Link>.</p>;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setErr("");
    const r = await fetch("/api/account/reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, token, password: pw }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); setErr(j.issues?.[0]?.message ?? j.error ?? "Failed"); return setState("idle"); }
    setState("done");
  }
  if (state === "done") return <div className="space-y-4 text-sm"><p className="rounded-lg bg-emerald-500/10 p-4 text-emerald-400 ">Password updated.</p><Button asChild className="w-full"><Link href="/login">Log in</Link></Button></div>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <div><Label>New password</Label><Input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></div>
      {err && <p className="text-sm text-red-400" role="alert">{err} {err.includes("expired") && <Link className="underline" href="/forgot">Request a new link</Link>}</p>}
      <Button className="w-full" disabled={state === "busy"}>{state === "busy" ? "Saving…" : "Update password"}</Button>
    </form>
  );
}
