"use client";
import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

const GoogleG = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
    <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.59-5.15 3.59-8.79z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.29a12 12 0 0 0 0 10.74l3.98-3.09z" />
    <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.98 3.09C6.22 6.87 8.87 4.76 12 4.76z" />
  </svg>
);
const GitHubMark = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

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
          {google && <Button className="w-full gap-2" variant="outline" onClick={() => oauth("google")}><GoogleG />Continue with Google</Button>}
          {microsoft && <Button className="w-full" variant="outline" onClick={() => oauth("azure-ad")}>Continue with Microsoft</Button>}
          {github && <Button className="w-full gap-2" variant="outline" onClick={() => oauth("github")}><GitHubMark />Continue with GitHub</Button>}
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
      {mode === "signup" && <p className="text-center text-xs text-muted-foreground">Free plan: 1 hour of recording a month, no card needed. By creating an account you agree to the <Link className="underline" href="/terms">Terms</Link> and <Link className="underline" href="/privacy">Privacy Policy</Link>.</p>}
    </div>
  );
}
