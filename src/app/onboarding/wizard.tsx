"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardBody } from "@/components/ui/card";

const steps = ["Workspace", "Calendar", "Project tool", "Chat & WhatsApp"];

const connect = (title: string, desc: string, items: { label: string; href: string }[]) => ({ title, desc, items });

const panels = [
  null,
  connect("Connect your calendar", "Promisely's bot joins meetings that have the toggle on. You can also upload recordings or paste transcripts.", [
    { label: "Google Calendar", href: "/api/integrations/google-calendar/connect" },
    { label: "Outlook Calendar", href: "/api/integrations/outlook-calendar/connect" },
  ]),
  connect("Where should tasks go?", "Approved tasks are pushed to your project tool. Skip to use Promisely's built-in board.", [
    { label: "Notion", href: "/api/integrations/notion/connect" },
    { label: "Jira", href: "/api/integrations/jira/connect" },
    { label: "Asana", href: "/api/integrations/asana/connect" },
    { label: "Linear", href: "/api/integrations/linear/connect" },
  ]),
  connect("Where should follow-ups happen?", "Owners get DMs with Done / Snooze / Reassign / Need-help buttons.", [
    { label: "Slack", href: "/api/integrations/slack/connect" },
  ]),
];

export function Wizard({ hasWorkspace, workspaceName }: { hasWorkspace: boolean; workspaceName?: string }) {
  const router = useRouter();
  const [step, setStep] = useState(hasWorkspace ? 1 : 0);
  const [name, setName] = useState(workspaceName ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    });
    setBusy(false);
    if (!r.ok) return setErr("Could not create workspace");
    setStep(1);
  }

  const panel = panels[step];
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted p-4">
      <Card className="w-full max-w-lg">
        <CardBody className="space-y-5 p-8">
          <ol className="flex gap-2 text-xs">
            {steps.map((s, i) => (
              <li key={s} className={`flex-1 rounded-full px-2 py-1 text-center ${i === step ? "bg-primary text-primary-foreground" : i < step ? "bg-emerald-500/15 text-emerald-400" : "bg-muted text-muted-foreground"}`}>
                {s}
              </li>
            ))}
          </ol>
          {step === 0 && (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); create(); }}>
              <h1 className="text-xl font-bold">Create your workspace</h1>
              <div><Label>Workspace name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Product Team" required minLength={2} /></div>
              {err && <p className="text-sm text-red-400">{err}</p>}
              <Button disabled={busy || name.length < 2}>Create workspace</Button>
            </form>
          )}
          {panel && (
            <div className="space-y-4">
              <h1 className="text-xl font-bold">{panel.title}</h1>
              <p className="text-sm text-muted-foreground">{panel.desc}</p>
              <div className="grid grid-cols-2 gap-2">
                {panel.items.map((i) => (
                  <Button key={i.label} variant="outline" asChild><a href={i.href}>{i.label}</a></Button>
                ))}
              </div>
              <div className="flex justify-between pt-2">
                <Button variant="ghost" onClick={() => (step === 3 ? router.push("/dashboard") : setStep(step + 1))}>Skip</Button>
                <Button onClick={() => (step === 3 ? router.push("/dashboard") : setStep(step + 1))}>{step === 3 ? "Finish" : "Next"}</Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </main>
  );
}
