"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setErr("");
    const r = await fetch("/api/account/forgot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error ?? "Something went wrong"); return setState("idle"); }
    setState("sent");
  }
  if (state === "sent") return <div className="space-y-4 text-sm"><p className="rounded-lg bg-emerald-500/10 p-4 text-emerald-400 ">If an account exists for <b>{email}</b>, a reset link is on its way. It's valid for 1 hour.</p><Link className="text-primary" href="/login">Back to log in</Link></div>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <div><Label>Email</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
      {err && <p className="text-sm text-red-400" role="alert">{err}</p>}
      <Button className="w-full" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send reset link"}</Button>
      <p className="text-center text-sm"><Link className="text-primary" href="/login">Back to log in</Link></p>
    </form>
  );
}
