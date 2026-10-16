"use client";
import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function AuthForm({ mode, google, microsoft, github, demo }: { mode: "login" | "signup"; google: boolean; microsoft: boolean; github?: boolean; demo: boolean }) {
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    if (mode === "signup") {
      const r = await fetch("/api/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setBusy(false);
        return setErr(j.issues?.[0]?.message ?? j.error ?? "Could not sign up");
      }
    }
    const res = await signIn("password", { email: f.email, password: f.password, redirect: false });
    setBusy(false);
    if (res?.error) return setErr("Wrong email or password");
    location.href = mode === "signup" ? "/onboarding" : "/dashboard";
  }

  const oauth = (id: string) => signIn(id, { callbackUrl: mode === "signup" ? "/onboarding" : "/dashboard" });
  return (
    <div className="space-y-4">
      {(google || microsoft || github) && (
        <div className="space-y-2">
          {google && <Button className="w-full" variant="outline" onClick={() => oauth("google")}>Continue with Google</Button>}
          {microsoft && <Button className="w-full" variant="outline" onClick={() => oauth("azure-ad")}>Continue with Microsoft</Button>}
          {github && <Button className="w-full" variant="outline" onClick={() => oauth("github")}>Continue with GitHub</Button>}
          <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        {mode === "signup" && <div><Label>Full name</Label><Input required value={f.name} onChange={set("name")} autoComplete="name" /></div>}
        <div><Label>Work email</Label><Input type="email" required value={f.email} onChange={set("email")} autoComplete="email" /></div>
        <div><div className="flex items-center justify-between"><Label>Password</Label>{mode === "login" && <Link href="/forgot" className="mb-1 text-xs text-primary">Forgot password?</Link>}</div><Input type="password" required minLength={mode === "signup" ? 8 : 1} value={f.password} onChange={set("password")} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder={mode === "signup" ? "At least 8 characters" : ""} /></div>
        {err && <p className="text-sm text-red-400" role="alert">{err}</p>}
        <Button className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}</Button>
      </form>
      {demo && <button className="text-xs text-muted-foreground underline" onClick={() => signIn("demo", { email: "demo@actionflow.dev", callbackUrl: "/dashboard" })}>Dev: demo login</button>}
      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? <>New here? <Link className="text-primary" href="/signup">Create an account</Link></> : <>Already have an account? <Link className="text-primary" href="/login">Log in</Link></>}
      </p>
      {mode === "signup" && <p className="text-center text-xs text-muted-foreground">Free plan: 5 meetings a month, no card needed. By creating an account you agree to the <Link className="underline" href="/terms">Terms</Link> and <Link className="underline" href="/privacy">Privacy Policy</Link>.</p>}
    </div>
  );
}
