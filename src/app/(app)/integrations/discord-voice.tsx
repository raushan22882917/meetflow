"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Unlink, X } from "lucide-react";
import { IntegrationIcon } from "@/components/integration-icons";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/lib/toast";

type Link = { guildId: string; guildName: string };

const COMMANDS: [string, string][] = [
  ["/notemaker join", "Bot joins your voice channel and starts recording"],
  ["/notemaker leave", "Stop and write the notes and tasks"],
  ["/notemaker status", "See what the bot is doing right now"],
  ["/notemaker ask", "Ask a question about your past meetings"],
];

function Step({ n, done, title, children }: { n: number; done?: boolean; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-lg border border-border p-3">
      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-medium ${done ? "bg-emerald-500/15 text-emerald-400" : "bg-muted text-muted-foreground"}`}>{done ? <Check className="h-3.5 w-3.5" /> : n}</span>
      <div className="min-w-0 flex-1 space-y-2 text-sm"><div className="font-medium">{title}</div>{children}</div>
    </div>
  );
}

/** Record Discord voice channels: invite the bot, link the server with a one-time code, then /notemaker join. */
export function DiscordVoice({ links, configured, inviteUrl, isAdmin }: { links: Link[]; configured: boolean; inviteUrl: string | null; isAdmin: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const linked = links.length > 0;

  async function makeCode() {
    setBusy(true);
    const r = await fetch("/api/discord/link-code", { method: "POST" });
    setBusy(false);
    if (!r.ok) return toast("Could not make a code", "error");
    setCode((await r.json()).code);
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { toast("Copy failed", "error"); }
  }
  async function unlink(l: Link) {
    if (!window.confirm(`Disconnect ${l.guildName}? Its voice calls will no longer be recorded.`)) return;
    const r = await fetch(`/api/discord?guildId=${encodeURIComponent(l.guildId)}`, { method: "DELETE" });
    if (r.ok) { toast("Disconnected"); router.refresh(); } else toast("Could not disconnect", "error");
  }
  const cmd = code ? `/notemaker link ${code}` : "";
  const [open, setOpen] = useState(false);

  return (
    <>
      <Card className="flex flex-col transition-colors hover:border-ring/40">
        <CardBody className="flex h-full flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <IntegrationIcon provider="discord" size={40} />
            {linked ? <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Connected</span> : null}
          </div>
          <div className="min-h-[3.25rem]">
            <div className="flex items-center gap-1.5 font-medium">Discord voice calls <Badge tone="brand">new</Badge></div>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">Bot records a voice channel, names each speaker, writes notes and tasks</p>
          </div>
          {linked && <p className="text-xs text-emerald-400">{links.map((l) => l.guildName).join(", ")}</p>}
          <div className="mt-auto pt-1">
            {!configured ? <Button size="sm" variant="outline" disabled>Coming soon</Button>
              : <Button size="sm" variant={linked ? "outline" : "brand"} onClick={() => setOpen(true)}>{linked ? "Manage" : "Set up"}</Button>}
          </div>
        </CardBody>
      </Card>

      {open && (
        <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Discord voice calls setup">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-3"><IntegrationIcon provider="discord" size={32} /><div><div className="font-medium">Discord voice calls</div><div className="text-xs text-muted-foreground">Setup</div></div></div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              <p className="text-sm text-muted-foreground">The bot joins a voice channel, names every speaker, and writes the notes and tasks when the call ends. It also answers questions from your past meetings.</p>
              <Step n={1} done={linked} title="Add the bot to your Discord server">
                {inviteUrl && <a href={inviteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md bg-[#5865F2] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90">Invite the bot <ExternalLink className="h-3.5 w-3.5" /></a>}
                <p className="text-xs text-muted-foreground">You need the Manage Server permission on that server.</p>
              </Step>
              <Step n={2} done={linked} title="Connect that server to this workspace">
                {isAdmin ? (code ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 text-foreground">{cmd}</code><Button size="sm" variant="outline" onClick={() => copy(cmd)}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy"}</Button></div>
                    <p className="text-xs text-muted-foreground">Paste this in any text channel of your Discord server. Valid for 15 minutes.</p>
                  </div>
                ) : <Button size="sm" variant="outline" onClick={makeCode} disabled={busy}>{busy ? "Making a code…" : "Get a code"}</Button>) : <p className="text-muted-foreground">Ask a workspace admin for a code.</p>}
              </Step>
              <Step n={3} done={false} title="Start a call">
                <p className="text-muted-foreground">Join a voice channel, then use these commands. The bot also leaves 60 seconds after everyone has left.</p>
                <div className="grid gap-1.5">
                  {COMMANDS.map(([c, d]) => <div key={c} className="rounded-md bg-muted/40 p-2"><code className="text-foreground">{c}</code><div className="text-xs text-muted-foreground">{d}</div></div>)}
                </div>
              </Step>

              {linked && (
                <div className="divide-y divide-border rounded-lg border border-border text-sm">
                  {links.map((l) => (
                    <div key={l.guildId} className="flex items-center justify-between p-3"><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" /><span className="font-medium">{l.guildName}</span></span>{isAdmin && <button aria-label={`Disconnect ${l.guildName}`} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => unlink(l)}><Unlink className="h-4 w-4" /></button>}</div>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">The bot posts a recording notice in the voice channel's chat when it joins. People who don't want to be recorded can leave the channel.</p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
