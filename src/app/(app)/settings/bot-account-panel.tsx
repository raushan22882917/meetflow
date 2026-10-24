"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

/** Set the bot's own Google account from the app: no server access needed. With it, the bot is let into meetings it is invited to without the host admitting it. */
export function BotAccountPanel({ email, own, isAdmin }: { email: string | null; own: boolean; isAdmin: boolean }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [addr, setAddr] = useState(email ?? "");
  const [open, setOpen] = useState(!email);
  const [busy, setBusy] = useState(false);

  async function save() {
    const f = file.current?.files?.[0];
    if (!f) return toast("Choose the google-state.b64 file first", "error");
    setBusy(true);
    const fd = new FormData();
    fd.append("email", addr);
    fd.append("file", f);
    const r = await fetch("/api/bot-account", { method: "PUT", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return toast(j.error ?? "Could not save", "error");
    toast("Bot account saved. It is used from the next meeting.");
    setOpen(false);
    router.refresh();
  }
  async function remove() {
    const r = await fetch("/api/bot-account", { method: "DELETE" });
    if (r.ok) { toast("Bot account removed"); router.refresh(); } else toast("Could not remove it", "error");
  }

  return (
    <div className="space-y-2 rounded-md border border-border p-3 text-xs text-muted-foreground">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-foreground">Bot's Google account</span>
        {email ? <span className="text-emerald-400">{email}{own ? "" : " (server default)"}</span> : <span>Not set</span>}
      </div>
      <p>Meet lets an invited Google account in without the host admitting it. Make a Google account just for the bot, sign it in once with the helper below, and upload the file here. Nothing to change on the server.</p>
      {isAdmin && !open && <div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>{email ? "Replace" : "Set up"}</Button>{own && <Button type="button" size="sm" variant="outline" onClick={remove}>Remove</Button>}</div>}
      {isAdmin && open && (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-4">
            <li>On your computer, in the project's <code className="text-foreground">worker</code> folder, run <code className="text-foreground">npx tsx scripts/save-google-login.ts</code>.</li>
            <li>Sign in to the bot's Google account in the window that opens. It closes by itself and writes <code className="text-foreground">google-state.b64</code>.</li>
            <li>Enter the account's email and upload that file.</li>
          </ol>
          <Input type="email" placeholder="notemaker.bot@gmail.com" value={addr} onChange={(e) => setAddr(e.target.value)} />
          <input ref={file} type="file" accept=".b64,.json,.txt" className="block text-xs" />
          <div className="flex gap-2"><Button type="button" size="sm" disabled={busy || !addr} onClick={save}>{busy ? "Saving…" : "Save bot account"}</Button>{email && <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>}</div>
          <p>The sign-in is stored encrypted. Use a dedicated account, never a personal one.</p>
        </div>
      )}
    </div>
  );
}
