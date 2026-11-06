import { Bot, Brain, CalendarClock, CheckCircle2, FileText, ListChecks, Mic, Video } from "lucide-react";
import { BRAND } from "@/lib/brand";

// Pure CSS/SVG motion (no client JS). Honors prefers-reduced-motion via globals.css.
const NODES = [
  { icon: Video, label: "Meeting", sub: "Meet · Zoom · Teams" },
  { icon: Bot, label: "Bot", sub: "joins & records" },
  { icon: FileText, label: "Transcript", sub: "en · hi · Hinglish" },
  { icon: Brain, label: "AI extraction", sub: "owner · due · quote" },
  { icon: ListChecks, label: "Review", sub: "approve in a click" },
  { icon: CalendarClock, label: "Follow-up", sub: "sync & reminders" },
];

export function SystemFlow() {
  return (
    <section id="system" className="mx-auto max-w-5xl px-6 py-16" aria-labelledby="sys-h">
      <p className="eyebrow section-eyebrow">Inside the system</p>
      <h2 id="sys-h" className="font-display mt-3 max-w-2xl text-4xl sm:text-5xl">Watch a meeting turn into finished work</h2>
      <p className="mt-4 max-w-2xl text-muted-foreground">One pipeline, six stages. Each one is automatic until it needs a human decision.</p>
      <div className="hero-frame mt-10"><div className="bg-grid rounded-[15px] bg-card p-6 sm:p-8">
        <ol className="grid grid-cols-2 gap-x-2 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
          {NODES.map((n, i) => (
            <li key={n.label} className="relative flex flex-col items-center text-center">
              <div className="m-stage relative grid h-14 w-14 place-items-center rounded-2xl border border-border bg-card" style={{ animationDelay: `${i * 1.1}s` }}>
                <n.icon className="h-6 w-6" aria-hidden />
                <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-foreground font-mono text-[10px] font-bold text-background">{i + 1}</span>
              </div>
              <div className="mt-3 text-sm font-medium">{n.label}</div>
              <div className="text-xs text-muted-foreground">{n.sub}</div>
              {i < NODES.length - 1 && (
                <svg className="absolute left-[calc(50%+2.2rem)] top-7 hidden h-2 w-[calc(100%-4.4rem)] text-muted-foreground lg:block" viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden>
                  <line x1="0" y1="1" x2="100" y2="1" stroke="currentColor" strokeWidth="1.5" className="m-flow" vectorEffect="non-scaling-stroke" />
                </svg>
              )}
            </li>
          ))}
        </ol>
      </div></div>
    </section>
  );
}

const LINES = [
  ["Priya", "I'll finalize the pricing page by Wednesday."],
  ["Rahul", "Main kal tak API docs bhej dunga."],
  ["Priya", "Someone needs to talk to legal."],
];
const STAGES = ["Joining", "Recording", "Transcribing", "Extracting", "Done"];

export function BotDemo() {
  return (
    <section id="bot" className="mx-auto max-w-5xl px-6 py-16" aria-labelledby="bot-h">
      <p className="eyebrow section-eyebrow">The bot</p>
      <h2 id="bot-h" className="font-display mt-3 max-w-2xl text-4xl sm:text-5xl">A visible notetaker, not a hidden recorder</h2>
      <p className="mt-4 max-w-2xl text-muted-foreground">{BRAND.name} joins under its own name, posts a recording notice, and leaves when the meeting ends. It never records silently.</p>
      <div className="mt-10 grid gap-5 md:grid-cols-5">
        <div className="card-glass p-6 md:col-span-2">
          <div className="relative mx-auto grid h-28 w-28 place-items-center">
            <span className="m-ring absolute inset-0 rounded-full border border-emerald-400/60" />
            <span className="m-ring absolute inset-0 rounded-full border border-emerald-400/40" style={{ animationDelay: "1.2s" }} />
            <span className="relative grid h-20 w-20 place-items-center rounded-full border border-border bg-card"><Bot className="h-9 w-9" aria-hidden /></span>
          </div>
          <div className="mt-5 flex h-10 items-end justify-center gap-1" aria-hidden>
            {Array.from({ length: 18 }).map((_, i) => (
              <span key={i} className="m-wave w-1 rounded-full bg-foreground/70" style={{ height: `${16 + ((i * 7) % 24)}px`, animationDelay: `${(i % 6) * 0.13}s` }} />
            ))}
          </div>
          <ul className="mt-5 flex flex-wrap justify-center gap-1.5 text-[11px]">
            {STAGES.map((s, i) => <li key={s} className="m-stage rounded-md border border-border bg-background/60 px-2 py-1 font-mono" style={{ animationDelay: `${i * 1.4}s` }}>{s}</li>)}
          </ul>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Mic className="h-3.5 w-3.5" aria-hidden />Self-hosted · MP3 audio · speaker labels</p>
        </div>
        <div className="card-glass space-y-3 p-6 text-sm md:col-span-3">
          <p className="eyebrow">Live transcript</p>
          {LINES.map(([who, text], i) => (
            <div key={text} className="m-rise rounded-lg border border-border bg-background/60 px-3 py-2" style={{ animationDelay: `${i * 2.6}s` }}>
              <span className="font-medium">{who}</span><span className="text-muted-foreground"> · {text}</span>
            </div>
          ))}
          <p className="eyebrow pt-2">Extracted</p>
          {[["Finalize pricing page", "Priya · Wed"], ["Send API docs to partners", "Rahul · Tomorrow"], ["Talk to legal", "No owner · needs review"]].map(([t, m], i) => (
            <div key={t} className="m-rise flex items-center gap-2 rounded-lg border border-border bg-card/70 px-3 py-2" style={{ animationDelay: `${1.3 + i * 2.6}s` }}>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden /><span className="flex-1 font-medium">{t}</span><span className="text-xs text-muted-foreground">{m}</span>
            </div>
          ))}
          <span className="m-caret inline-block h-4 w-1.5 bg-foreground/70 align-middle" aria-hidden />
        </div>
      </div>
    </section>
  );
}
