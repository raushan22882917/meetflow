"use client";
import { useRef, useState } from "react";
import { FileText, Presentation, FileType, Trash2, UploadCloud, MessageSquareText, CloudDownload } from "lucide-react";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";
import { EmptyState } from "@/components/ui/app-ui";

type Doc = { id: string; name: string; kind: string; sizeBytes: number; chars: number; createdAt: string };
const Icon = ({ kind }: { kind: string }) => (kind === "pptx" ? <Presentation className="h-4 w-4" /> : kind === "pdf" ? <FileType className="h-4 w-4" /> : <FileText className="h-4 w-4" />);
const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function FilesView({ initial, limit, answerOn, answers, canEdit, isAdmin }: { initial: Doc[]; limit: number | null; answerOn: boolean; answers: number; canEdit: boolean; isAdmin: boolean }) {
  const [docs, setDocs] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [on, setOn] = useState(answerOn);
  const [drag, setDrag] = useState(false);
  const [pickerBusy, setPickerBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function loadScript(src: string) {
    return new Promise<void>((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const el = document.createElement("script");
      el.src = src; el.async = true; el.onload = () => resolve(); el.onerror = () => reject(new Error("load"));
      document.head.appendChild(el);
    });
  }
  async function syncDriveFile(fileId: string, name: string) {
    const r = await fetch("/api/google-workspace/files", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fileId }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (r?.ok && j.doc) {
      setDocs((d) => [{ ...j.doc, sizeBytes: j.doc.chars ?? 0, createdAt: new Date().toISOString() }, ...d.filter((x) => x.id !== j.doc.id)]);
      toast(`${name} added from Google Drive`);
    } else toast(j?.error ?? `Could not add ${name}`, "error");
  }
  /** Opens Google's file picker. MeetFlow only ever sees the files you choose here. */
  async function openPicker() {
    setPickerBusy(true);
    try {
      const r = await fetch("/api/google-workspace/files", { cache: "no-store" });
      const cfg = await r.json().catch(() => ({}));
      if (!r.ok) { toast(cfg?.error ?? "Connect Google Drive in Integrations first", "error"); return; }
      await loadScript("https://apis.google.com/js/api.js");
      const g = (window as any).gapi;
      await new Promise<void>((res) => g.load("picker", { callback: res }));
      const gp = (window as any).google.picker;
      const view = new gp.DocsView().setIncludeFolders(false).setSelectFolderEnabled(false);
      new gp.PickerBuilder()
        .addView(view)
        .enableFeature(gp.Feature.MULTISELECT_ENABLED)
        .setOAuthToken(cfg.accessToken)
        .setDeveloperKey(cfg.apiKey)
        .setAppId(cfg.appId)
        .setOrigin(window.location.origin)
        .setCallback(async (data: any) => {
          if (data.action !== gp.Action.PICKED) return;
          for (const d of data.docs ?? []) await syncDriveFile(d.id, d.name);
        })
        .build()
        .setVisible(true);
    } catch {
      toast("Could not open Google Drive. Check your connection and try again.", "error");
    } finally {
      setPickerBusy(false);
    }
  }

  async function upload(files: FileList | File[]) {
    setBusy(true);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/knowledge", { method: "POST", body: fd }).catch(() => null);
      const j = await r?.json().catch(() => ({}));
      if (r?.ok) { setDocs((d) => [{ ...j.doc, sizeBytes: f.size, createdAt: new Date().toISOString() }, ...d]); toast(`${f.name} added`); }
      else toast(j?.error ?? `Could not add ${f.name}`, "error");
    }
    setBusy(false);
  }
  async function remove(d: Doc) {
    const r = await fetch(`/api/knowledge/${d.id}`, { method: "DELETE" });
    if (r.ok) { setDocs((x) => x.filter((y) => y.id !== d.id)); toast("Removed"); } else toast("Could not remove it", "error");
  }
  async function toggle(v: boolean) {
    setOn(v);
    const r = await fetch("/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ botAnswerChat: v }) });
    if (!r.ok) { setOn(!v); toast("Could not change that setting", "error"); } else toast(v ? "The bot will answer questions in chat" : "The bot will not answer in chat");
  }

  return (
    <div className="space-y-4">
      <Card><CardBody className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3"><MessageSquareText className="mt-0.5 h-5 w-5 text-brand" /><div><div className="font-medium">Answer questions in the meeting chat</div><p className="text-sm text-muted-foreground">Short answers, only from the files below, in the language of the question. Quiet when the files don't cover it. {answers > 0 && <>{answers} answered so far.</>}</p></div></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!isAdmin} checked={on} onChange={(e) => toggle(e.target.checked)} />{on ? "On" : "Off"}</label>
      </CardBody></Card>

      {canEdit && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}
          className={`flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center transition-colors ${drag ? "border-brand bg-muted/40" : "border-border"}`}
        >
          <UploadCloud className="h-7 w-7 text-muted-foreground" />
          <p className="text-sm">Drop PDF, PowerPoint (.pptx), Word (.docx) or text files here</p>
          <p className="text-xs text-muted-foreground">Up to 15 MB each{limit ? ` · ${docs.length} of ${limit} files used` : ""}. Scanned PDFs without text can't be read.</p>
          <input ref={input} type="file" multiple hidden accept=".pdf,.pptx,.docx,.txt,.md,.csv,.json,.html" onChange={(e) => e.target.files && upload(e.target.files)} />
          <Button type="button" size="sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Reading files…" : "Choose files"}</Button>
        </div>
      )}

      {canEdit && (
        <Card><CardBody className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium"><CloudDownload className="h-4 w-4 text-primary" /> Add from Google Drive</div>
            <p className="mt-1 text-xs text-muted-foreground">You choose the files in Google&apos;s own picker. MeetFlow can only read the files you pick, nothing else in your Drive.</p>
          </div>
          <Button type="button" size="sm" variant="outline" disabled={pickerBusy} onClick={openPicker}>{pickerBusy ? "Opening…" : "Choose from Google Drive"}</Button>
        </CardBody></Card>
      )}

      <Card className="divide-y divide-border">
        {docs.length === 0 && <EmptyState icon={UploadCloud} title="No files yet" body="Add your pricing deck, FAQ or product document and the bot can answer from it." />}
        {docs.map((d) => (
          <div key={d.id} className="flex items-center justify-between gap-3 p-3 text-sm">
            <div className="flex min-w-0 items-center gap-3"><span className="text-muted-foreground"><Icon kind={d.kind} /></span><div className="min-w-0"><div className="truncate font-medium">{d.name}</div><div className="text-xs text-muted-foreground">{size(d.sizeBytes)} · {d.chars.toLocaleString()} characters read</div></div></div>
            {canEdit && <button aria-label={`Remove ${d.name}`} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => remove(d)}><Trash2 className="h-4 w-4" /></button>}
          </div>
        ))}
      </Card>
      <p className="text-xs text-muted-foreground">Files are stored encrypted. The bot only reads them to answer, and every answer it posts is listed on that meeting's page. People in the meeting can see what the bot says in chat, so share only what attendees may see.</p>
    </div>
  );
}
