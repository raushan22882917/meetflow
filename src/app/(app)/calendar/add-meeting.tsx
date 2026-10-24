"use client";
import { ReplyControls, replyToApi, type Reply } from "@/components/reply-controls";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { TEMPLATES } from "@/lib/ai/templates";
import { toast } from "@/lib/toast";
import { NewMeetingForm } from "../meetings/new/form";

type Tab = "schedule" | "join" | "past";
const TABS: [Tab, string][] = [["schedule", "Schedule"], ["join", "Join now"], ["past", "Past meeting"]];
const pad = (n: number) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nextSlot = () => { const d = new Date(Date.now() + 30 * 60_000); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Opens the add-meeting drawer from anywhere on the page (the header button or a day on the grid). */
export const openAddMeeting = (detail: { date?: string; tab?: Tab } = {}) => window.dispatchEvent(new CustomEvent("app:add-meeting", { detail }));

export function AddMeetingButton({ label = "Add meeting" }: { label?: string }) {
  return <Button onClick={() => openAddMeeting()}><Plus className="mr-1.5 h-4 w-4" />{label}</Button>;
}

/** Small "+" in a calendar day cell: schedule a meeting on that day. */
export function AddOnDay({ date }: { date: string }) {
  return <button onClick={() => openAddMeeting({ date, tab: "schedule" })} aria-label={`Add a meeting on ${date}`} title="Add a meeting" className="absolute right-1 top-1 hidden rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground group-hover:block focus:block"><Plus className="h-3.5 w-3.5" /></button>;
}

function ScheduleForm({ date, onDone }: { date?: string; onDone: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ title: "", date: date ?? today(), time: date ? "09:00" : nextSlot(), url: "", type: "general", bot: true, reply: { mode: "default", notes: "" } as Reply });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/meetings/schedule", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: f.title, scheduledAt: new Date(`${f.date}T${f.time}`).toISOString(), meetingUrl: f.url.trim(), type: f.type, botEnabled: f.bot, ...replyToApi(f.reply) }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "Could not schedule the meeting.");
    toast(j.bot ? "Meeting scheduled. The bot will join at the start time." : "Meeting added to your calendar.");
    onDone();
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-4 text-sm">
      <div><Label>Title</Label><Input required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Weekly product sync" maxLength={200} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>Date</Label><Input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><Label>Start time</Label><Input type="time" required value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
      </div>
      <div><Label>Video link (Meet, Zoom or Teams)</Label><Input type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://meet.google.com/abc-defg-hij" /></div>
      <div><Label>Meeting type</Label><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></div>
      <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-0.5" checked={f.bot && !!f.url.trim()} disabled={!f.url.trim()} onChange={(e) => setF({ ...f, bot: e.target.checked })} /><span>Send the bot to take notes<span className="block text-xs text-muted-foreground">{f.url.trim() ? "It joins at the start time and waits for people if it arrives first." : "Add a video link to turn this on."}</span></span></label>
      {f.bot && !!f.url.trim() && <ReplyControls value={f.reply} onChange={(reply) => setF({ ...f, reply })} />}
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      <Button disabled={busy || !f.title.trim()} className="w-full">{busy ? "Saving…" : "Add to calendar"}</Button>
    </form>
  );
}

export function AddMeetingDrawer({ initialTab }: { initialTab?: Tab }) {
  const router = useRouter();
  const [open, setOpen] = useState(!!initialTab);
  const [tab, setTab] = useState<Tab>(initialTab ?? "schedule");
  const [date, setDate] = useState<string | undefined>();
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ date?: string; tab?: Tab }>).detail ?? {}; setDate(d.date); setTab(d.tab ?? "schedule"); setOpen(true); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("app:add-meeting", on);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("app:add-meeting", on); window.removeEventListener("keydown", esc); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function close() {
    setOpen(false);
    if (location.search.includes("add=")) router.replace("/calendar", { scroll: false }); // so a refresh doesn't reopen it
  }
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Add a meeting">
      <div className="absolute inset-0 bg-black/50" onClick={close} />
      <aside className="relative flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-medium"><CalendarPlus className="h-4 w-4" aria-hidden />Add a meeting</div>
          <button onClick={close} aria-label="Close" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div role="tablist" className="flex gap-1 border-b border-border px-3">
          {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2.5 text-sm ${tab === k ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{label}</button>)}
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "schedule" && <ScheduleForm date={date} onDone={close} />}
          {tab === "join" && <div><p className="mb-3 text-xs text-muted-foreground">Paste the link of a meeting that is happening right now and the bot joins within seconds.</p><NewMeetingForm section="join" /></div>}
          {tab === "past" && <div><p className="mb-3 text-xs text-muted-foreground">Already had the meeting? Paste the transcript or upload the recording to get notes and action items.</p><NewMeetingForm section="past" /></div>}
        </div>
      </aside>
    </div>
  );
}
