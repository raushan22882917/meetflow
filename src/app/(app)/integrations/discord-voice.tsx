"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, Unlink } from "lucide-react";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

type Link = { guildId: string; guildName: string };

/** Record Discord voice channels: invite the bot, link the server with a one-time code, then /notemaker join. */
export function DiscordVoice({ links, configured, inviteUrl, isAdmin }: { links: Link[]; configured: boolean; inviteUrl: string | null; isAdmin: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function makeCode() {
    setBusy(true);
    const r = await fetch("/api/discord/link-code", { method: "POST" });
    setBusy(false);
    if (!r.ok) return toast("Could not make a code", "error");
    setCode((await r.json()).code);
  }
  async function unlink(l: Link) {
    if (!window.confirm(`Disconnect ${l.guildName}? Its voice calls will no longer be recorded.`)) return;
    const r = await fetch(`/api/discord?guildId=${encodeURIComponent(l.guildId)}`, { method: "DELETE" });
    if (r.ok) { toast("Disconnected"); router.refresh(); } else toast("Could not disconnect", "error");
  }

  return (
    <Card className="mb-6"><CardBody className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border"><Mic className="h-4 w-4" /></span>
        <div>
          <div className="font-medium">Discord voice calls</div>
          <p className="text-sm text-muted-foreground">The Notemaker bot joins a voice channel, writes the notes and tasks when the call ends, and answers <code>/notemaker ask</code> from your past meetings. Every speaker is named, because Discord sends each person's audio separately.</p>
        </div>
      </div>

      {!configured ? (
        <p className="rounded-md border border-border bg-muted/30 p-3 text-sm text-muted-foreground">The Discord bot isn't switched on for this server yet. Once it is, you'll see the invite link and a code here.</p>
      ) : (
        <ol className="list-decimal space-y-3 pl-5 text-sm">
          <li>Add the bot to your Discord server. {inviteUrl && <a className="font-medium text-brand underline underline-offset-4" href={inviteUrl} target="_blank" rel="noreferrer">Invite the bot</a>}</li>
          <li>Connect the server to this workspace. {isAdmin ? (code ? <span>In any channel type <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">/notemaker link {code}</code> (valid 15 minutes).</span> : <Button size="sm" variant="outline" onClick={makeCode} disabled={busy}>{busy ? "Making a code…" : "Get a code"}</Button>) : "Ask a workspace admin for a code."}</li>
          <li>Join a voice channel and type <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">/notemaker join</code>. Type <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">/notemaker leave</code> to stop. The bot also leaves 60 seconds after everyone has left.</li>
        </ol>
      )}

      {links.length > 0 && (
        <div className="divide-y divide-border rounded-lg border border-border text-sm">
          {links.map((l) => (
            <div key={l.guildId} className="flex items-center justify-between p-3"><span><span className="font-medium">{l.guildName}</span> <span className="text-xs text-emerald-400">connected</span></span>{isAdmin && <button aria-label={`Disconnect ${l.guildName}`} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => unlink(l)}><Unlink className="h-4 w-4" /></button>}</div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">The bot posts a recording notice in the voice channel's chat when it joins. People who don't want to be recorded can leave the channel.</p>
    </CardBody></Card>
  );
}
