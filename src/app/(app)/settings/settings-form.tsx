"use client";
import { BotAccountPanel } from "./bot-account-panel";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import type { WorkspaceSettings } from "@/lib/settings";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function SettingsForm({ botAccess, ai, initial, isAdmin, plan, me }: { botAccess: { email: string | null; own: boolean; calendar: boolean; canInvite: boolean }; ai: { provider: "gemini" | null; model: string; stt: "gemini" | null; bot: "recall" | "self" | null; email: "smtp" | "resend" | null; tokens: number; meetings: number }; initial: WorkspaceSettings; isAdmin: boolean; plan: string; me: { timezone: string; phone: string } }) {
  const [profile, setProfile] = useState(me);
  const [pmsg, setPmsg] = useState("");
  const [mail, setMail] = useState("");
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState("");
  const set = <K extends keyof WorkspaceSettings>(k: K, v: WorkspaceSettings[K]) => setS((p) => ({ ...p, [k]: v }));

  async function save() {
    const r = await fetch("/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(s) });
    setMsg(r.ok ? "Saved ✓" : "Could not save");
    router.refresh();
  }
  async function purge(scope: "transcripts" | "meetings") {
    if (!confirm(`Permanently delete all ${scope}? This cannot be undone.`)) return;
    const r = await fetch(`/api/settings?scope=${scope}`, { method: "DELETE" });
    setMsg(r.ok ? `Deleted ${(await r.json()).deleted} ${scope}` : "Failed");
  }
  async function saveProfile() {
    const r = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ timezone: profile.timezone, phone: profile.phone || null }) });
    setPmsg(r.ok ? "Saved ✓" : "Invalid time zone or phone");
  }
  const dis = !isAdmin;
  const row = "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm";
  return (
    <div className="settings-form min-w-0 max-w-3xl flex-1 space-y-5">
    <Card id="services" className="scroll-mt-24"><CardHeader><CardTitle>AI &amp; services</CardTitle></CardHeader><CardBody className="space-y-2 text-sm">
      {([[`Task extraction (Google Gemini)`, !!ai.provider, ai.provider ? `${ai.model} · ${ai.tokens.toLocaleString()} tokens across ${ai.meetings} meetings this month` : "Not connected. Add GEMINI_API_KEY in .env — until then a basic keyword fallback is used."], [`Audio transcription${ai.stt ? ` (Gemini)` : ""}`, !!ai.stt, ai.stt ? "Connected · multimodal speaker diarization on" : "Add GEMINI_API_KEY to transcribe audio files. Pasted transcripts work without it."], [`Email${ai.email ? ` (${ai.email === "smtp" ? "your SMTP server" : "Resend"})` : ""}`, !!ai.email, ai.email ? "Connected: password-reset, invite and reminder emails are sent" : "Not configured: set SMTP_HOST (your own mailbox) or RESEND_API_KEY. Until then emails are only logged, so password resets and invites can't be delivered."], ["Meeting bot", !!ai.bot, ai.bot === "self" ? "Self-hosted worker (WORKER_SECRET set). Make sure the worker container is running." : ai.bot === "recall" ? "Recall.ai connected" : "Not configured. Run the self-hosted worker (set WORKER_SECRET, see worker/README.md) or set RECALL_API_KEY."]] as const).map(([n, ok, d]) => (
        <div key={n} className="flex items-start gap-2"><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-500"}`} /><div><div className="font-medium">{n}</div><div className="text-xs text-muted-foreground">{d}</div></div></div>
      ))}
      {isAdmin && <div className="flex items-center gap-3 border-t border-border pt-3"><Button type="button" size="sm" variant="outline" onClick={async () => { setMail("Sending…"); const r = await fetch("/api/settings/test-email", { method: "POST" }); const j = await r.json().catch(() => ({})); setMail(r.ok ? `Sent to ${j.to} ✓` : j.error ?? "Failed"); }}>Send test email</Button><span className="text-xs text-muted-foreground">{mail}</span></div>}
    </CardBody></Card>
    <CalendarFeed />
    <AccountCard isAdmin={isAdmin} />
    <Card id="profile" className="scroll-mt-24"><CardHeader><CardTitle>My profile</CardTitle></CardHeader><CardBody className="space-y-3">
      <div className="flex items-center justify-between gap-4 text-sm"><Label>Time zone (reminders respect this)</Label><Input className="w-56" value={profile.timezone} onChange={(e) => setProfile({ ...profile, timezone: e.target.value })} /></div>
      <div className="flex items-center justify-between gap-4 text-sm"><Label>WhatsApp number (+91…)</Label><Input className="w-56" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder="+919876543210" /></div>
      <div className="flex items-center gap-3"><Button type="button" size="sm" onClick={saveProfile}>Save profile</Button><span className="text-sm text-muted-foreground">{pmsg}</span></div>
    </CardBody></Card>
    <fieldset disabled={dis} className="space-y-4">
      <Card id="reminders" className="scroll-mt-24"><CardHeader><CardTitle>Reminders</CardTitle></CardHeader><CardBody className="space-y-3">
        <div className={row}><Label>Remind before due (hours)</Label><Input className="w-24" type="number" value={s.reminders.beforeDueHours} onChange={(e) => set("reminders", { ...s.reminders, beforeDueHours: +e.target.value })} /></div>
        <div className={row}><Label>Escalate to organizer after overdue (hours)</Label><Input className="w-24" type="number" value={s.reminders.escalateAfterHours} onChange={(e) => set("reminders", { ...s.reminders, escalateAfterHours: +e.target.value })} /></div>
        {(["onDueDate", "overdueNudge", "dailyDigest", "weeklyReport"] as const).map((k) => (
          <label key={k} className={row}><span>{{ onDueDate: "Remind on the due date", overdueNudge: "Nudge when overdue", dailyDigest: "Daily digest", weeklyReport: "Weekly report" }[k]}</span><input type="checkbox" checked={s.reminders[k]} onChange={(e) => set("reminders", { ...s.reminders, [k]: e.target.checked })} /></label>
        ))}
        <div className={row}><Label>Notify via</Label><Select className="w-40" value={s.notifyChannel} onChange={(e) => set("notifyChannel", e.target.value as never)}><option value="EMAIL">Email</option><option value="SLACK">Slack</option><option value="TEAMS">Teams</option><option value="DISCORD">Discord</option><option value="GCHAT">Google Chat</option><option value="TELEGRAM">Telegram</option><option value="WHATSAPP" disabled={plan === "FREE"}>WhatsApp (Pro)</option></Select></div>
      </CardBody></Card>
      <Card id="hours" className="scroll-mt-24"><CardHeader><CardTitle>Working hours & quiet hours (per-user time zone)</CardTitle></CardHeader><CardBody className="space-y-3">
        <div className={row}><Label>Working hours</Label><span className="flex gap-2"><Input type="time" value={s.workingHours.start} onChange={(e) => set("workingHours", { ...s.workingHours, start: e.target.value })} /><Input type="time" value={s.workingHours.end} onChange={(e) => set("workingHours", { ...s.workingHours, end: e.target.value })} /></span></div>
        <div className="flex gap-1">{DAYS.map((d, i) => <button type="button" key={d} onClick={() => set("workingHours", { ...s.workingHours, days: s.workingHours.days.includes(i) ? s.workingHours.days.filter((x) => x !== i) : [...s.workingHours.days, i] })} className={`rounded-md border px-2 py-1 text-xs ${s.workingHours.days.includes(i) ? "bg-primary text-primary-foreground" : ""}`}>{d}</button>)}</div>
        <div className={row}><Label>Quiet hours (no messages)</Label><span className="flex gap-2"><Input type="time" value={s.quietHours.start} onChange={(e) => set("quietHours", { ...s.quietHours, start: e.target.value })} /><Input type="time" value={s.quietHours.end} onChange={(e) => set("quietHours", { ...s.quietHours, end: e.target.value })} /></span></div>
      </CardBody></Card>
      <Card id="extraction" className="scroll-mt-24"><CardHeader><CardTitle>Extraction</CardTitle></CardHeader><CardBody className="space-y-3">
        <label className={row}><span>Bot joins all calendar meetings by default</span><input type="checkbox" checked={s.botDefaultOn} onChange={(e) => set("botDefaultOn", e.target.checked)} /></label>
        <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
          <div className="text-sm font-medium">Bot access</div>
          <div className={row}><Label>Wait for people to arrive (minutes)</Label><Input className="w-24" type="number" min={1} max={120} value={s.botWaitMinutes} onChange={(e) => set("botWaitMinutes", Math.max(1, Math.min(120, +e.target.value || 20)))} /></div>
          <p className="-mt-1 text-xs text-muted-foreground">The bot can join before anyone else, so notes start even if people are busy. It leaves if nobody shows up in this time, and 60 seconds after everyone has left.</p>
          <BotAccountPanel email={botAccess.email} own={botAccess.own} isAdmin={isAdmin} />
          <label className={row}><span>Bot answers questions in the meeting chat<span className="block text-xs text-muted-foreground">Answers only from the files you share under Knowledge → Shared files, in one to three sentences. If the files don't cover a question it stays quiet. Needs Pro.</span></span><input type="checkbox" disabled={!isAdmin} checked={s.botAnswerChat} onChange={(e) => set("botAnswerChat", e.target.checked)} /></label>
          <label className={row}><span>Let the bot invite itself to my meetings{!botAccess.email && <span className="block text-xs text-muted-foreground">Set the bot's Google account above first.</span>}</span><input type="checkbox" disabled={!botAccess.email || !isAdmin} checked={s.botSelfInvite} onChange={(e) => set("botSelfInvite", e.target.checked)} /></label>
          {s.botSelfInvite && botAccess.email && (
            <div className="space-y-2 rounded-md border border-border p-3 text-xs text-muted-foreground">
              <p>With your approval, MeetFlow adds <b className="text-foreground">{botAccess.email}</b> as a guest to meetings you organise and have turned the bot on for. No email is sent to anyone, and Google lets the bot in without the host admitting it. Only meetings you organise are changed.</p>
              {botAccess.canInvite ? <p className="text-emerald-400">Calendar permission granted.</p> : botAccess.calendar ? <a className="inline-block rounded-md border border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted" href="/api/integrations/google-calendar/connect?mode=invite">Allow MeetFlow to add guests to my events</a> : <p>Connect Google Calendar first under Integrations.</p>}
            </div>
          )}
        </div>
        {s.botDefaultOn && <div className={row}><Label>Which meetings</Label><select className="h-9 rounded-md border border-border bg-background px-2 text-sm" value={s.botScope} onChange={(e) => set("botScope", e.target.value as "all" | "organizer")}><option value="all">Every calendar meeting</option><option value="organizer">Only meetings organised by a team member</option></select></div>}
        <div><Label>Tracked terms (competitors, topics, risk words), comma-separated</Label><Input value={s.trackers.join(", ")} onChange={(e) => set("trackers", e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20))} placeholder="pricing, competitor-x, churn, legal" /></div>
        <div><Label>Names and terms Mishka should recognise (people, products, places), comma-separated</Label><Input value={s.botVocabulary.join(", ")} onChange={(e) => set("botVocabulary", e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 60))} placeholder="Raushan, Autobot360, Hinglish, Gurugram" /></div>
        <label className={row}><span>Auto-approve confident tasks (skip review)</span><input type="checkbox" checked={s.autoApprove} onChange={(e) => set("autoApprove", e.target.checked)} /></label>
        {s.autoApprove && <div className={row}><Label>Minimum confidence</Label><Input className="w-24" type="number" step="0.05" min="0" max="1" value={s.autoApproveMinConfidence} onChange={(e) => set("autoApproveMinConfidence", +e.target.value)} /></div>}
        <div className={row}><Label>Languages</Label><span className="flex gap-3 text-xs">{(["en", "hi", "hinglish"] as const).map((l) => <label key={l}><input type="checkbox" checked={s.languages.includes(l)} onChange={(e) => set("languages", e.target.checked ? [...s.languages, l] : s.languages.filter((x) => x !== l))} /> {l}</label>)}</span></div>
      </CardBody></Card>
      <Card id="privacy" className="scroll-mt-24"><CardHeader><CardTitle>Privacy & retention</CardTitle></CardHeader><CardBody className="space-y-3">
        <div className={row}><Label>Delete transcripts after (days, blank = keep)</Label><Input className="w-24" type="number" min="7" value={s.retentionDays ?? ""} onChange={(e) => set("retentionDays", e.target.value ? +e.target.value : null)} /></div>
        <div><Label>Bot recording announcement (leave as is for the built-in message that explains your integrations)</Label><Input value={s.consentMessage} onChange={(e) => set("consentMessage", e.target.value)} /></div>
        <div className="flex gap-2 border-t border-border pt-3"><Button type="button" variant="outline" size="sm" onClick={() => purge("transcripts")}>Delete all transcripts</Button><Button type="button" variant="destructive" size="sm" onClick={() => purge("meetings")}>Delete all meetings</Button></div>
      </CardBody></Card>
      {isAdmin && <div className="flex items-center gap-3"><Button type="button" onClick={save}>Save settings</Button><span className="text-sm text-muted-foreground">{msg}</span></div>}
    </fieldset>
    </div>
  );
}

function CalendarFeed() {
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const load = async (rotate = false) => {
    if (rotate && !confirm("Rotate the link? Calendars subscribed to the old link will stop updating.")) return;
    const r = await fetch("/api/me/ics", { method: rotate ? "POST" : "GET" });
    setUrl((await r.json()).url ?? "");
    setMsg(rotate ? "New link generated" : "");
  };
  return (
    <Card id="calendar-feed" className="scroll-mt-24"><CardHeader><CardTitle>My tasks in your calendar</CardTitle></CardHeader><CardBody className="space-y-3 text-sm">
      <p className="text-xs text-muted-foreground">Subscribe to a private feed of your open tasks with due dates (Google Calendar → Other calendars → From URL; Apple/Outlook: Subscribe to calendar). Anyone with the link can see your task titles, so treat it like a password.</p>
      {url ? (
        <div className="flex gap-2"><Input readOnly value={url} onFocus={(e) => e.target.select()} /><Button type="button" variant="outline" onClick={() => navigator.clipboard?.writeText(url)}>Copy</Button><Button type="button" variant="ghost" onClick={() => load(true)}>Rotate</Button></div>
      ) : <Button type="button" variant="outline" onClick={() => load()}>Show my calendar link</Button>}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </CardBody></Card>
  );
}

function AccountCard({ isAdmin }: { isAdmin: boolean }) {
  const [msg, setMsg] = useState("");
  async function del() {
    const t = prompt('This permanently deletes your account (and your workspace if you are its only member). Type DELETE to confirm.');
    if (t !== "DELETE") return;
    const r = await fetch("/api/me", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) });
    if (!r.ok) return setMsg((await r.json().catch(() => ({}))).error ?? "Could not delete");
    await signOut({ callbackUrl: "/" });
  }
  return (
    <Card id="account" className="scroll-mt-24"><CardHeader><CardTitle>Account &amp; data</CardTitle></CardHeader><CardBody className="space-y-3 text-sm">
      <p className="text-xs text-muted-foreground">Your data, your call. Download a copy or delete your account at any time (GDPR / DPDP).</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" asChild><a href="/api/me/export">Download my data</a></Button>
        {isAdmin && <Button type="button" variant="outline" size="sm" asChild><a href="/api/settings/export">Export workspace (incl. transcripts)</a></Button>}
        <Button type="button" variant="destructive" size="sm" onClick={del}>Delete my account</Button>
      </div>
      {msg && <p className="text-xs text-red-400">{msg}</p>}
    </CardBody></Card>
  );
}
