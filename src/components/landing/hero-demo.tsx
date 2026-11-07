"use client";
import { useEffect, useState } from "react";
import { Bell, CalendarClock, Check, CheckSquare, FileText, Inbox, Lightbulb, MessageSquare, Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = ["Capture", "Transcript", "Summary", "Tasks", "Remind"] as const;
type Tab = (typeof TABS)[number];

const CAPTIONS: Record<Tab, string> = {
  Capture: "The notetaker joins under its own name and posts a recording notice in the chat.",
  Transcript: "Every line has a speaker and a timestamp, in English, Hindi or Hinglish.",
  Summary: "Decisions, owners and due dates, ready a minute after the call ends.",
  Tasks: "Each task shows the quote it came from. Approve it, and it lands in your tool.",
  Remind: "Owners get a nudge where they already talk, and the organizer hears when something slips.",
};

/** Hero product window: a segmented control switches the main pane, cycling on its own until someone clicks. */
export function HeroDemo() {
  const [tab, setTab] = useState<Tab>("Summary");
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setTab((cur) => TABS[(TABS.indexOf(cur) + 1) % TABS.length]), 5200);
    return () => clearInterval(t);
  }, [auto]);

  return (
    <div className="mx-auto mt-10 max-w-6xl px-3 sm:px-6">
      <div role="tablist" aria-label="Product views" className="mx-auto flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full border border-white/[0.08] bg-white/[0.04] p-1 text-[13px] [scrollbar-width:none]">
        {TABS.map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => { setTab(t); setAuto(false); }}
            className={cn("shrink-0 rounded-full px-3.5 py-1.5 transition-colors", tab === t ? "bg-white/[0.12] text-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.08)]" : "text-muted-foreground hover:text-foreground")}>
            {t}
          </button>
        ))}
      </div>

      <figure className="mt-8">
        <div className="lp-window relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141414] text-left shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]">
          <div className="grid lg:grid-cols-[13rem_1fr_15rem] md:grid-cols-[13rem_1fr]">
            <Sidebar />
            <section className="min-h-[27rem] min-w-0 border-white/[0.06] p-4 sm:p-6 md:border-l lg:border-r" aria-live="polite">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">Weekly product sync</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Google Meet · 32 min · 4 speakers</p>
                </div>
                <span className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-muted-foreground sm:flex">
                  <Search className="h-3.5 w-3.5" aria-hidden />Search meetings<kbd className="ml-3 rounded bg-white/[0.08] px-1 font-mono text-[10px]">⌘K</kbd>
                </span>
              </div>
              <div key={tab} className="lp-fade mt-5">
                {tab === "Capture" && <CapturePane />}
                {tab === "Transcript" && <TranscriptPane />}
                {tab === "Summary" && <SummaryPane />}
                {tab === "Tasks" && <TasksPane />}
                {tab === "Remind" && <RemindPane />}
              </div>
            </section>
            <RightRail />
          </div>
        </div>
        <figcaption className="mx-auto mt-5 max-w-xl text-center text-sm text-muted-foreground">{CAPTIONS[tab]}</figcaption>
      </figure>
    </div>
  );
}

function Sidebar() {
  const nav: [typeof Inbox, string, string?, boolean?][] = [[CalendarClock, "Today", "3"], [FileText, "All meetings", "248", true], [CheckSquare, "Action items", "12"], [Lightbulb, "Decisions", "31"], [Search, "Search"]];
  const folders: [string, string][] = [["Product", "bg-sky-400"], ["Sales calls", "bg-orange-400"], ["Hiring", "bg-emerald-400"], ["1:1s", "bg-violet-400"]];
  return (
    <aside className="hidden flex-col p-3 md:flex" aria-hidden>
      <div className="flex gap-1.5 px-1.5 pb-4 pt-1"><span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" /></div>
      <ul className="space-y-0.5 text-[13px]">
        {nav.map(([I, l, n, on]) => (
          <li key={l} className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5", on ? "bg-white/[0.07] text-foreground" : "text-muted-foreground")}>
            <I className="h-3.5 w-3.5" />{l}{n && <span className="ml-auto font-mono text-[11px] opacity-70">{n}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-5 px-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">Folders</p>
      <ul className="mt-1.5 space-y-0.5 text-[13px] text-muted-foreground">
        {folders.map(([l, c]) => <li key={l} className="flex items-center gap-2.5 px-2 py-1.5"><span className={cn("h-2 w-2 rounded-full", c)} />{l}</li>)}
      </ul>
      <div className="mt-auto rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-xs">
        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Up next · 2:30 PM</p>
        <p className="mt-1.5 font-medium">Acme renewal call</p>
        <p className="mt-1 flex items-center gap-1.5 text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Notetaker will join</p>
      </div>
    </aside>
  );
}

function RightRail() {
  const moments: [string, string][] = [["04:12", "Pricing feedback"], ["14:02", "Docs deadline"], ["19:40", "Decision made"], ["27:15", "Needs an owner"]];
  const talk: [string, number][] = [["Priya", 38], ["Rahul", 27], ["Anita", 21], ["Sam", 14]];
  return (
    <aside className="hidden p-4 lg:block" aria-hidden>
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Key moments</p>
      <ul className="mt-3 space-y-1.5 text-xs">
        {moments.map(([t, l]) => <li key={t} className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2"><span className="font-mono text-[11px] text-orange-400">{t}</span>{l}</li>)}
      </ul>
      <p className="mt-6 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Talk time</p>
      <ul className="mt-3 space-y-2.5 text-xs">
        {talk.map(([n, p], i) => (
          <li key={n} className="flex items-center gap-2.5">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[9px] font-semibold">{n[0]}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]"><span className={cn("block h-full rounded-full", i === 0 ? "bg-orange-400" : "bg-sky-400/80")} style={{ width: `${p * 2.2}%` }} /></span>
            <span className="w-8 text-right font-mono text-[11px] text-muted-foreground">{p}%</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{children}</p>;

function CapturePane() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
        <span className="relative grid h-10 w-10 place-items-center rounded-full bg-red-500/15"><span className="m-ring absolute inset-0 rounded-full border border-red-400/50" /><span className="h-2.5 w-2.5 rounded-full bg-red-400" /></span>
        <div className="min-w-0 flex-1"><p className="text-sm font-medium">Notemaker Notetaker is recording</p><p className="text-xs text-muted-foreground">Joined at 11:00 · visible to everyone in the call</p></div>
        <span className="font-mono text-sm tabular-nums">12:48</span>
      </div>
      <div className="flex h-16 items-center justify-center gap-[3px] rounded-xl border border-white/[0.06] bg-white/[0.02]" aria-hidden>
        {Array.from({ length: 48 }, (_, i) => <span key={i} className="m-wave w-[3px] rounded-full bg-white/50" style={{ height: `${20 + ((i * 37) % 70)}%`, animationDelay: `${(i % 12) * 0.08}s` }} />)}
      </div>
      <ul className="space-y-2 text-sm">
        {[["Recording notice posted in the meeting chat", true], ["4 speakers matched to the calendar invite", true], ["Language detected: Hindi + English", true], ["Transcript and tasks when the call ends", false]].map(([t, ok]) => (
          <li key={t as string} className="flex items-center gap-2.5 text-muted-foreground"><span className={cn("grid h-4 w-4 place-items-center rounded-full", ok ? "bg-emerald-400/15 text-emerald-300" : "border border-white/15")}>{ok && <Check className="h-2.5 w-2.5" />}</span><span className={ok ? "text-foreground/90" : ""}>{t as string}</span></li>
        ))}
      </ul>
    </div>
  );
}

function TranscriptPane() {
  const lines: [string, string, string, boolean?][] = [
    ["Priya", "13:48", "Pricing page ka copy final hai? We should ship it this week."],
    ["Rahul", "14:02", "API docs main kal tak bhej dunga partners ko.", true],
    ["Anita", "19:40", "Let's postpone the mobile release to next month."],
    ["Sam", "27:15", "Someone needs to talk to legal about data retention."],
  ];
  return (
    <ul className="space-y-4 text-sm">
      {lines.map(([n, t, s, hl]) => (
        <li key={t} className="flex gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[11px] font-semibold">{n[0]}</span>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{n}</span> <span className="font-mono">{t}</span></p>
            <p className={cn("mt-1 leading-6", hl && "rounded-md bg-orange-400/10 px-1.5 text-orange-100 ring-1 ring-orange-400/25")}>{s}</p>
            {hl && <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-orange-300"><Sparkles className="h-3 w-3" />Task found: Send API docs to partners · Rahul · tomorrow</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function SummaryPane() {
  return (
    <div className="space-y-5 text-sm">
      <p className="leading-6 text-foreground/90">The team agreed to ship the new pricing page this week and hold the mobile release for a month. Rahul owns the partner API docs; legal review still needs an owner.</p>
      <div>
        <Label>Decisions</Label>
        <ul className="mt-2.5 space-y-2">{["Pricing page ships this week.", "Mobile release moves to next month.", "Partners get API docs before the launch."].map((d) => <li key={d} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />{d}</li>)}</ul>
      </div>
      <div>
        <Label>Action items</Label>
        <ul className="mt-2.5 divide-y divide-white/[0.06] rounded-xl border border-white/[0.06]">
          {[["Finalize pricing page", "Priya", "Wed", true], ["Send API docs to partners", "Rahul", "Tomorrow", false], ["Talk to legal about retention", "No owner yet", "—", false]].map(([t, o, d, done]) => (
            <li key={t as string} className="flex items-center gap-3 px-3 py-2.5">
              <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded border", done ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : "border-white/20")}>{done && <Check className="h-2.5 w-2.5" />}</span>
              <span className={cn("min-w-0 flex-1 truncate", done && "text-muted-foreground line-through")}>{t as string}</span>
              <span className={cn("hidden text-xs sm:inline", o === "No owner yet" ? "text-amber-300" : "text-muted-foreground")}>{o as string}</span>
              <span className="w-16 text-right text-xs text-muted-foreground">{d as string}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 text-xs">
        <MessageSquare className="h-4 w-4 text-muted-foreground" />Recap for #product is drafted<span className="ml-auto rounded-md bg-foreground px-2.5 py-1 font-medium text-background">Review</span>
      </div>
    </div>
  );
}

function TasksPane() {
  const tasks: [string, string, string, number, "ok" | "flag"][] = [
    ["Finalize pricing page", "Priya · Wed", "“I'll finalize it by Wednesday”", 96, "ok"],
    ["Send API docs to partners", "Rahul · Tomorrow", "“main kal tak bhej dunga”", 92, "ok"],
    ["Talk to legal about data retention", "Owner unclear", "“someone needs to talk to legal”", 61, "flag"],
  ];
  return (
    <ul className="space-y-2.5 text-sm">
      {tasks.map(([t, m, q, c, s]) => (
        <li key={t} className={cn("rounded-xl border p-3.5", s === "flag" ? "border-amber-400/25 bg-amber-400/[0.06]" : "border-white/[0.06] bg-white/[0.02]")}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t}</p>
              <p className={cn("mt-0.5 text-xs", s === "flag" ? "text-amber-300" : "text-muted-foreground")}>{m} · {c}% sure</p>
              <p className="mt-2 text-xs italic text-muted-foreground">{q}</p>
            </div>
            {s === "ok"
              ? <span className="shrink-0 rounded-md bg-foreground px-2.5 py-1 text-xs font-medium text-background">Approve</span>
              : <span className="shrink-0 rounded-md border border-white/15 px-2.5 py-1 text-xs">Pick owner</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function RemindPane() {
  return (
    <div className="space-y-4 text-sm">
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />Slack · direct message to Rahul</p>
        <p className="mt-3 font-medium">Due tomorrow: Send API docs to partners</p>
        <p className="mt-1 text-xs text-muted-foreground">“main kal tak bhej dunga” · Weekly product sync</p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-md bg-foreground px-3 py-1.5 font-medium text-background">Done</span><span className="rounded-md border border-white/15 px-3 py-1.5">Snooze 24h</span><span className="rounded-md border border-white/15 px-3 py-1.5">Reassign</span></div>
      </div>
      <ul className="space-y-2 text-xs">
        {[["24h before due", "Reminder sent", "text-emerald-300"], ["Due date", "Reminder sent", "text-emerald-300"], ["Overdue +1 day", "Owner nudged", "text-sky-300"], ["Overdue +48h", "Organizer alerted", "text-amber-300"]].map(([a, b, c]) => (
          <li key={a} className="flex items-center gap-3 rounded-lg border border-white/[0.06] px-3 py-2"><Bell className="h-3.5 w-3.5 text-muted-foreground" /><span className="flex-1">{a}</span><span className={c}>{b}</span></li>
        ))}
      </ul>
    </div>
  );
}
