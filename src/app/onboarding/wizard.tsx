"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bot, Building2, CalendarDays, Check, ClipboardPaste, ListChecks, MessageSquare, Rocket, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { IntegrationIcon } from "@/components/integration-icons";
import { AppLogo } from "@/components/logo";

type Tool = { provider: string; label: string; kind: string; connected: boolean };

const STEPS = [
  { label: "Workspace", Icon: Building2 },
  { label: "Calendar", Icon: CalendarDays },
  { label: "Project tool", Icon: ListChecks },
  { label: "Chat", Icon: MessageSquare },
  { label: "Done", Icon: Rocket },
] as const;

const COPY = [
  null,
  { title: "Connect your calendar", desc: "Your meetings with a Meet, Zoom or Teams link appear automatically, and the bot joins them on time. You can also paste a link or a transcript any time.", kind: "CALENDAR", empty: "Calendar sign-in isn't configured yet." },
  { title: "Where should tasks go?", desc: "Approved tasks are sent to your project tool and kept in sync. Optional: Notemaker has its own task board, so you can skip this.", kind: "PM", empty: "No project tools are configured yet. You can use Notemaker's built-in board." },
  { title: "Where should reminders go?", desc: "Owners get reminders with Done, Snooze and Reassign buttons. Email works out of the box, so this is optional too.", kind: "COMMS", empty: "Chat apps can be added later from Integrations. Reminders go to email until then." },
] as const;

export function Wizard({ hasWorkspace, workspaceName, tools, initialStep, error }: { hasWorkspace: boolean; workspaceName?: string; tools: Tool[]; initialStep: number; error?: string }) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [name, setName] = useState(workspaceName ?? "");
  const [err, setErr] = useState(error ? `Connection failed: ${error}` : "");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/workspaces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    setBusy(false);
    if (!r.ok) return setErr("Could not create the workspace. Try a different name.");
    setStep(1);
    router.refresh();
  }

  const copy = COPY[step];
  const list = copy ? tools.filter((t) => t.kind === copy.kind) : [];
  const pct = (step / (STEPS.length - 1)) * 100;

  return (
    <main className="relative flex min-h-screen flex-col items-center bg-background px-4 py-10">
      <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-72" aria-hidden />
      <Link href="/" className="relative mb-8" aria-label="Notemaker home"><AppLogo size={22} /></Link>

      <div className="relative w-full max-w-xl">
        <div className="mb-6">
          <ol className="mb-3 flex items-center justify-between">
            {STEPS.map(({ label, Icon }, i) => (
              <li key={label} className="flex flex-1 flex-col items-center gap-1.5 text-center" aria-current={i === step ? "step" : undefined}>
                <span className={`grid h-9 w-9 place-items-center rounded-full border transition-colors ${i < step ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : i === step ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground"}`}>
                  {i < step ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span className={`hidden text-[11px] sm:block ${i === step ? "font-medium text-foreground" : "text-muted-foreground"}`}>{label}</span>
              </li>
            ))}
          </ol>
          <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground transition-all duration-500" style={{ width: `${pct}%` }} /></div>
        </div>

        <div className="card-glass space-y-6 p-6 sm:p-8">
          {err && <p role="alert" className="rounded-md border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">{err}</p>}

          {step === 0 && (
            <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); create(); }}>
              <div>
                <h1 className="font-display text-3xl">Create your workspace</h1>
                <p className="mt-2 text-sm text-muted-foreground">A workspace is your team's home for meetings, tasks and reminders. Teammates join by invite.</p>
              </div>
              <div><Label htmlFor="ws">Workspace name</Label><Input id="ws" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Product Team" required minLength={2} maxLength={80} /></div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[[Bot, "A bot joins your Meet, Zoom or Teams calls and records them"], [ListChecks, "Action items with owners and deadlines, ready to approve"], [Users, "Reminders until the work is done"]].map(([I, t]) => {
                  const Ico = I as typeof Bot;
                  return <li key={t as string} className="flex items-center gap-2.5"><Ico className="h-4 w-4 shrink-0 text-foreground" aria-hidden />{t as string}</li>;
                })}
              </ul>
              <Button className="w-full" disabled={busy || name.trim().length < 2}>{busy ? "Creating…" : "Create workspace"}<ArrowRight className="ml-1.5 h-4 w-4" /></Button>
            </form>
          )}

          {copy && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-3xl">{copy.title}</h1>
                <p className="mt-2 text-sm text-muted-foreground">{copy.desc}</p>
              </div>
              {list.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {list.map((t) => (
                    <a key={t.provider} href={t.connected ? undefined : `/api/integrations/${t.provider}/connect?from=onboarding`} aria-disabled={t.connected}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-sm transition-colors ${t.connected ? "border-emerald-400/30 bg-emerald-400/5" : "border-border bg-card/50 hover:bg-card"}`}>
                      <IntegrationIcon provider={t.provider} size={36} />
                      <span className="flex-1 font-medium">{t.label}</span>
                      {t.connected ? <span className="flex items-center gap-1 text-xs text-emerald-300"><Check className="h-3.5 w-3.5" />Connected</span> : <span className="text-xs text-muted-foreground">Connect</span>}
                    </a>
                  ))}
                </div>
              ) : <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{copy.empty}</p>}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-3xl">You're all set</h1>
                <p className="mt-2 text-sm text-muted-foreground">Try Notemaker on a real meeting. Pick one to start.</p>
              </div>
              <div className="grid gap-2">
                {[
                  { href: "/dashboard", Icon: Bot, t: "Send the bot to a meeting now", d: "Paste a Meet, Zoom or Teams link on the dashboard." },
                  { href: "/calendar?add=past", Icon: ClipboardPaste, t: "Paste a transcript or upload audio", d: "See extracted tasks in seconds." },
                  { href: "/team", Icon: Users, t: "Invite your team", d: "Owners get their tasks and reminders." },
                ].map(({ href, Icon, t, d }) => (
                  <Link key={t} href={href} className="flex items-center gap-3 rounded-xl border border-border bg-card/50 p-3 transition-colors hover:bg-card">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted"><Icon className="h-4 w-4" /></span>
                    <span className="flex-1"><span className="block text-sm font-medium">{t}</span><span className="block text-xs text-muted-foreground">{d}</span></span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {step > 0 && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              {step < 4 ? <Button variant="ghost" onClick={() => setStep(Math.max(hasWorkspace || step > 1 ? 1 : 0, step - 1))} disabled={step === 1}><ArrowLeft className="mr-1.5 h-4 w-4" />Back</Button> : <span />}
              {step < 4 ? (
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setStep(step + 1)}>Skip</Button>
                  <Button onClick={() => setStep(step + 1)}>{step === 3 ? "Finish" : "Next"}<ArrowRight className="ml-1.5 h-4 w-4" /></Button>
                </div>
              ) : <Button onClick={() => router.push("/dashboard")}>Go to dashboard<ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
