"use client";
import { useEffect, useState } from "react";
import { ArrowUp, Check, Paperclip, RefreshCw } from "lucide-react";
import { IntegrationIcon } from "../integration-icons";
import { cn } from "@/lib/utils";

const STEPS = [
  { line: "Capture the meeting", title: "Capture", body: "A notetaker joins Google Meet, Zoom or Teams under a visible name. Or paste a transcript, or upload the audio." },
  { line: "Approve what it found", title: "Approve", body: "Every task comes with the quote it came from. Unclear owners and dates are flagged for you, never guessed." },
  { line: "Let it follow up", title: "Follow up", body: "Tasks land in Jira, Asana, Notion or Trello. Owners get reminders, and the organizer hears when something slips." },
];

/** Three-step "how it works": a big stacked headline that tracks the active step, then three illustrated columns. */
export function Steps() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 4000);
    return () => clearInterval(t);
  }, [auto]);
  const pick = (i: number) => { setActive(i); setAuto(false); };

  return (
    <div className="mx-auto max-w-6xl px-6">
      <h2 id="how-h" className="font-hero text-[2rem] leading-[1.12] sm:text-5xl">
        {STEPS.map((s, i) => (
          <button key={s.line} type="button" onClick={() => pick(i)} className={cn("block text-left transition-colors duration-500", active === i ? "text-foreground" : "text-white/25 hover:text-white/45")}>
            {s.line}<sup className={cn("ml-1 font-mono text-[11px] tracking-normal sm:text-xs", active === i ? "text-orange-400" : "")}>0{i + 1}</sup>
          </button>
        ))}
      </h2>

      <div className="mt-12 grid gap-8 md:grid-cols-3 md:gap-5">
        {STEPS.map((s, i) => (
          <button key={s.title} type="button" onClick={() => pick(i)} className="group text-left">
            <div className={cn("lp-card grid aspect-[4/3] place-items-center p-5 transition-colors", active === i && "border-white/[0.14]")}>
              {i === 0 && <Wave />}
              {i === 1 && <Ask />}
              {i === 2 && <Sync />}
            </div>
            <div className="relative mt-5 h-px bg-white/[0.08]">
              <span className={cn("absolute inset-y-0 left-0 bg-orange-400", active === i && auto ? "lp-progress" : active === i ? "w-1/2" : "w-0")} />
            </div>
            <p className={cn("mt-3 font-mono text-[11px]", active === i ? "text-orange-400" : "text-muted-foreground")}>0{i + 1}</p>
            <h3 className="mt-3 font-medium">{s.title}</h3>
            <p className="mt-1.5 max-w-xs text-sm leading-6 text-muted-foreground">{s.body}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function Wave() {
  return (
    <div className="flex h-10 items-center gap-[4px]" aria-hidden>
      {[0.4, 0.75, 1, 0.6, 0.85, 0.45].map((h, i) => <span key={i} className="m-wave w-[4px] rounded-full bg-white/80" style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s` }} />)}
    </div>
  );
}

function Ask() {
  return (
    <div className="w-full max-w-[16rem] rounded-xl border border-white/[0.1] bg-[#1b1b1b] p-3 text-left text-[13px] shadow-lg" aria-hidden>
      <p className="leading-5">Who is sending the API docs, and by when?</p>
      <div className="mt-3 flex items-center justify-end gap-2 text-muted-foreground"><Paperclip className="h-3.5 w-3.5" /><span className="grid h-5 w-5 place-items-center rounded-full bg-foreground text-background"><ArrowUp className="h-3 w-3" /></span></div>
    </div>
  );
}

function Sync() {
  return (
    <div className="w-full max-w-[16rem] space-y-1.5 text-left text-xs" aria-hidden>
      <div className="flex items-center justify-between pb-1.5 text-muted-foreground">
        <span className="flex items-center gap-1.5"><RefreshCw className="h-3.5 w-3.5" />Updating 3 tools</span>
        <span className="flex -space-x-1">{["jira", "notion", "slack"].map((p) => <IntegrationIcon key={p} provider={p} size={16} className="rounded ring-2 ring-[#161616]" />)}</span>
      </div>
      {["OPS-142 created in Jira", "Row added to Notion", "Reminder set in Slack"].map((t) => (
        <div key={t} className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-muted-foreground"><span>{t}</span><Check className="h-3.5 w-3.5 text-emerald-400" /></div>
      ))}
    </div>
  );
}
