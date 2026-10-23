"use client";
import { useCallback, useEffect, useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { clock } from "@/lib/transcript-export";

type C = { id: string; kind: "comment" | "highlight"; body: string; at: number | null; createdAt: string; author: string; mine: boolean };

/** Discussion and bookmarked moments for a meeting. Type @name to notify a teammate. */
export function CommentsPanel({ meetingId, canWrite, isAdmin }: { meetingId: string; canWrite: boolean; isAdmin: boolean }) {
  const [items, setItems] = useState<C[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/comments?meetingId=${meetingId}`);
    if (r.ok) setItems((await r.json()).comments);
  }, [meetingId]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    const h = () => load();
    window.addEventListener("comments:changed", h);
    return () => window.removeEventListener("comments:changed", h);
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/comments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meetingId, body: text }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? "Could not post.");
    setText(""); load();
  }
  const highlights = items.filter((i) => i.kind === "highlight");
  const comments = items.filter((i) => i.kind === "comment");

  return (
    <Card>
      <CardHeader><CardTitle>Discussion ({comments.length})</CardTitle></CardHeader>
      <CardBody className="space-y-4 text-sm">
        {highlights.length > 0 && (
          <div className="space-y-1.5">
            <div className="eyebrow">Highlights</div>
            {highlights.map((h) => (
              <div key={h.id} className="flex items-start gap-2 rounded-md border border-amber-400/20 bg-amber-400/5 p-2">
                <Bookmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden />
                <a href={`?t=${Math.floor(h.at ?? 0)}#t${Math.floor(h.at ?? 0)}`} className="flex-1 hover:underline"><span className="text-xs text-muted-foreground">{clock(h.at ?? 0)} · {h.author}</span><br />{h.body}</a>
                {(h.mine || isAdmin) && <button aria-label="Remove highlight" onClick={async () => { await fetch(`/api/comments/${h.id}`, { method: "DELETE" }); load(); }} className="text-muted-foreground hover:text-foreground"><Trash2 className="h-3.5 w-3.5" /></button>}
              </div>
            ))}
          </div>
        )}
        <div className="space-y-2">
          {comments.map((c) => (
            <div key={c.id} className="rounded-md border border-border p-2.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground"><span className="font-medium text-foreground">{c.author}</span><span className="flex items-center gap-2">{new Date(c.createdAt).toLocaleString()}{(c.mine || isAdmin) && <button aria-label="Delete comment" onClick={async () => { await fetch(`/api/comments/${c.id}`, { method: "DELETE" }); load(); }} className="hover:text-foreground"><Trash2 className="h-3.5 w-3.5" /></button>}</span></div>
              <p className="mt-1 whitespace-pre-line">{c.body.split(/(@[\p{L}\p{N}._+-]+)/gu).map((p, i) => (p.startsWith("@") ? <span key={i} className="rounded bg-sky-400/15 px-0.5 text-sky-300">{p}</span> : p))}</p>
            </div>
          ))}
          {!comments.length && <p className="text-muted-foreground">No comments yet.</p>}
        </div>
        {canWrite && (
          <form onSubmit={send} className="space-y-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={4000} placeholder="Add a comment. Use @name to notify someone." className="w-full rounded-md border border-border bg-background p-2 text-sm" />
            {err && <p role="alert" className="text-xs text-red-400">{err}</p>}
            <button disabled={busy || !text.trim()} className="h-8 rounded-md bg-primary px-3 text-xs text-primary-foreground disabled:opacity-40">Comment</button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
