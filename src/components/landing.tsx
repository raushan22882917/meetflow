import Link from "next/link";
import { ArrowRight, Check, Mail, MessageSquare, Search } from "lucide-react";
import { SiteFooter, SiteHeader } from "./site/chrome";
import { FaqList } from "./seo/faq-list";
import { JsonLd } from "./seo/json-ld";
import { FAQS } from "@/lib/content/faq";
import { GUIDES } from "@/lib/content/guides";
import { BRAND } from "@/lib/brand";
import { IntegrationIcon } from "./integration-icons";
import { HeroDemo } from "./landing/hero-demo";
import { Steps } from "./landing/steps";
import { enabledCatalog } from "@/lib/integrations/enabled";
import { faqLd, softwareLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

/** Only tools the product really connects to: the enabled integrations plus the meeting platforms the notetaker joins. */
const tools: { key: string; label: string }[] = [{ key: "meet", label: "Google Meet" }, { key: "zoom", label: "Zoom" }, ...enabledCatalog().map((c) => ({ key: c.provider, label: c.label }))];
const rotate = <T,>(a: T[], n: number) => [...a.slice(n % a.length), ...a.slice(0, n % a.length)];

const pill = "inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium transition-colors";

export function Landing() {
  return (
    <div className="bg-[#0b0b0b] text-foreground">
      <JsonLd data={[softwareLd(), faqLd(FAQS)]} />
      <SiteHeader />
      <main>
        {/* HERO */}
        <section className="relative overflow-hidden pb-16 pt-16 sm:pt-24">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(50%_100%_at_50%_0%,hsl(0_0%_100%/0.07),transparent)]" aria-hidden />
          <div className="relative mx-auto max-w-4xl px-6 text-center">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-xs text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-orange-400" aria-hidden />AI meeting notes &amp; follow-up for Meet, Zoom and Teams</p>
            <h1 className="font-hero text-[2.6rem] leading-[1.02] [text-wrap:balance] sm:text-6xl lg:text-[5rem]">Every meeting, followed through.</h1>
            <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-[17px]">{BRAND.name} listens to your calls, pulls out every promise with an owner and a due date, puts it in your task tool, and reminds people until it&apos;s done. In English, Hindi and Hinglish.</p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/signup" className={cn(pill, "bg-white text-black hover:bg-white/90")}>Start free <ArrowRight className="h-3.5 w-3.5" /></Link>
              <Link href="/#how" className={cn(pill, "border border-white/10 text-foreground hover:bg-white/[0.05]")}>How it works</Link>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Free plan with 1 hour of recording a month · No card needed</p>
          </div>
          <div className="mx-auto mt-10 max-w-4xl px-6">
            <img src="/images/meetmind-gemini-live.svg" alt="MeetFlow Gemini Live Voice Assistant, Google Calendar & Task Extraction" className="w-full rounded-2xl border border-white/10 shadow-2xl" />
          </div>
          <HeroDemo />
        </section>

        {/* WHAT IS IT: the plain definition search and AI answer engines quote */}
        <section className="mx-auto max-w-4xl px-6 pt-16" aria-labelledby="what-h">
          <div className="grid gap-8 rounded-[24px] border border-white/[0.06] bg-[#121212] p-6 sm:p-10 md:grid-cols-[1fr_1.4fr]">
            <h2 id="what-h" className="font-hero text-[1.75rem] leading-[1.1] sm:text-4xl">What is {BRAND.name}?</h2>
            <div>
              <p className="leading-7 text-foreground/90">{BRAND.definition}</p>
              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                {([["Joins", "Google Meet, Zoom, Microsoft Teams"], ["Languages", "English, Hindi, Hinglish"], ["Sends tasks to", tools.slice(2, 6).map((t) => t.label).join(", ")], ["Reminds on", "Slack, Teams, WhatsApp, email"]] as const).map(([k, v]) => (
                  <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5">{v}</dd></div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* FEATURES BENTO */}
        <section id="features" className="mx-auto max-w-6xl px-6 py-20 sm:py-28" aria-labelledby="feat-h">
          <div className="text-center">
            <h2 id="feat-h" className="font-hero mx-auto max-w-2xl text-[2rem] leading-[1.1] sm:text-5xl">Follow-ups that happen without anyone chasing.</h2>
            <p className="mt-4 text-muted-foreground">Joins the call. Finds the work. Keeps it moving.</p>
          </div>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Feature title="Joins any call" body="Google Meet, Zoom or Microsoft Teams. No call? Paste a transcript or upload the recording."><CallArt /></Feature>
            <Feature title="Knows who said what" body="Speakers are matched to the calendar invite, so every task has the right name on it."><SpeakersArt /></Feature>
            <Feature title="Speaks Hinglish" body="“Main kal tak bhej dunga” becomes a task due tomorrow. English, Hindi and Hinglish all work."><LanguageArt /></Feature>
            <Feature title="Owners and due dates" body="Every task gets a person, a date, and a link to the moment it was promised."><OwnersArt /></Feature>
            <Feature title="Synced both ways" body="Tasks land in Jira, Asana, Notion, Trello or ClickUp. Close one there and the reminders stop here."><SyncArt /></Feature>
            <Feature title="Every decision, searchable" body="Find what was decided, by whom, in which meeting. Assistants can ask too, through the MCP server."><SearchArt /></Feature>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how" className="py-16 sm:py-24" aria-labelledby="how-h"><Steps /></section>

        {/* WHERE YOUR TEAM WORKS */}
        <section className="mx-auto max-w-6xl px-6 py-20 sm:py-28" aria-labelledby="where-h">
          <h2 id="where-h" className="font-hero text-center text-[2rem] leading-[1.1] sm:text-5xl">Reminders where people already are.</h2>
          <div className="mt-14 grid gap-8 md:grid-cols-3 md:gap-5">
            <Surface title="In Slack and Teams" body="A direct message the day before it's due, with Done, Snooze and Reassign right there."><SlackArt /></Surface>
            <Surface title="On WhatsApp" body="For teams that live on their phones. Quiet hours and time zones are respected."><PhoneArt /></Surface>
            <Surface title="In the organizer's inbox" body="A weekly report of promises made versus kept, and an alert when something is 48 hours late."><ReportArt /></Surface>
          </div>
        </section>

        {/* TEAMS */}
        <section className="px-3 pb-6 sm:px-6" aria-labelledby="teams-h">
          <div className="mx-auto grid max-w-6xl items-center gap-12 overflow-hidden rounded-[28px] border border-white/[0.06] bg-[#151515] px-6 py-14 sm:px-12 lg:grid-cols-[1.1fr_1fr] lg:py-20">
            <div>
              <p className="eyebrow">{BRAND.name} for teams</p>
              <h2 id="teams-h" className="font-hero mt-5 text-[2.1rem] leading-[1.08] sm:text-5xl">Every meeting, one shared follow-up list</h2>
              <p className="mt-6 max-w-md text-muted-foreground">Shared workspaces, roles for owners, admins and members, and a decision log the whole team can search.</p>
              <p className="mt-4 max-w-md text-muted-foreground">Admins get an audit log, analytics on promises kept, and control over how long recordings are kept.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/pricing" className={cn(pill, "border border-white/10 hover:bg-white/[0.05]")}>See pricing</Link>
                <Link href="/signup" className={cn(pill, "bg-white text-black hover:bg-white/90")}>Start a team for free</Link>
              </div>
              <ul className="mt-10 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {["Encrypted at rest", "Consent notice built in", "GDPR & DPDP friendly"].map((t, i) => <li key={t} className="flex items-center gap-3">{i > 0 && <span aria-hidden>·</span>}{t}</li>)}
              </ul>
            </div>
            <Orbit />
          </div>
        </section>

        {/* MARQUEE */}
        <section className="overflow-hidden py-16" aria-labelledby="tools-h">
          <p id="tools-h" className="text-center text-sm text-muted-foreground">Follow-ups land in the tools you already use</p>
          <div className="mt-8 space-y-3 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
            {[0, 4, 8].map((n, row) => (
              <div key={row} className="flex w-max gap-3" style={{ animation: `lp-marquee ${40 + row * 6}s linear infinite${row % 2 ? " reverse" : ""}` }} aria-hidden={row > 0}>
                {[0, 1].flatMap((dup) => rotate(tools, n).map((t) => (
                  <span key={`${dup}-${t.key}`} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#151515] py-2 pl-2 pr-4 text-sm" aria-hidden={dup === 1}>
                    <IntegrationIcon provider={t.key} size={26} className="rounded-lg" />{t.label}
                  </span>
                )))}
              </div>
            ))}
          </div>
          <p className="mt-8 text-center text-sm"><Link href="/connect" className="group inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">See every integration <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link></p>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto grid max-w-6xl gap-10 px-6 py-20 lg:grid-cols-[1fr_1.6fr]" aria-labelledby="faq-h">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h2 id="faq-h" className="font-hero text-[2rem] leading-[1.1] sm:text-5xl">Questions, answered.</h2>
            <p className="mt-4 text-muted-foreground">Setup, the API and every integration are in the docs.</p>
            <div className="mt-6 flex flex-col gap-2 text-sm">
              <Link href="/docs" className="group inline-flex items-center gap-1.5 hover:underline">Read the docs <ArrowRight className="h-3.5 w-3.5" /></Link>
              {GUIDES.slice(0, 3).map((g) => <Link key={g.slug} href={`/guides/${g.slug}`} className="text-muted-foreground hover:text-foreground">{g.h1}</Link>)}
            </div>
          </div>
          <FaqList items={FAQS} />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function Feature({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <article className="lp-card group flex flex-col p-3">
      <div className="grid h-52 place-items-center overflow-hidden rounded-xl border border-white/[0.05] bg-[#101010] px-5" aria-hidden>{children}</div>
      <div className="px-3 pb-3 pt-5">
        <h3 className="font-medium">{title}</h3>
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{body}</p>
      </div>
    </article>
  );
}

function Surface({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <article className="text-center">
      <div className="lp-card grid h-72 place-items-center overflow-hidden px-5" aria-hidden>{children}</div>
      <h3 className="mt-6 font-medium">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-muted-foreground">{body}</p>
    </article>
  );
}

/* ---------- illustrations (decorative, hidden from screen readers by their wrappers) ---------- */

const Row = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-xs", className)}>{children}</div>;

function CallArt() {
  return (
    <div className="w-full max-w-[15rem] space-y-3">
      <Row className="py-2.5"><IntegrationIcon provider="meet" size={22} className="rounded-md" /><span className="flex-1"><span className="block text-[10px] text-muted-foreground">Notetaker joined</span>Weekly product sync</span><span className="flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] text-red-300"><span className="h-1.5 w-1.5 rounded-full bg-red-400" />Live</span></Row>
      <div className="flex h-8 items-center justify-center gap-[3px]">{Array.from({ length: 28 }, (_, i) => <span key={i} className="m-wave w-[2px] rounded-full bg-white/40" style={{ height: `${25 + ((i * 41) % 70)}%`, animationDelay: `${(i % 9) * 0.1}s` }} />)}</div>
      <div className="flex justify-center gap-2">{["meet", "zoom", "teams"].map((p, i) => <span key={p} className={cn("rounded-lg border p-1.5", i === 0 ? "border-white/20 bg-white/[0.06]" : "border-white/[0.06] opacity-60")}><IntegrationIcon provider={p} size={18} className="rounded" /></span>)}</div>
    </div>
  );
}

function SpeakersArt() {
  return (
    <div className="w-full max-w-[15rem] space-y-2.5">
      {[["Priya", "w-3/4"], ["Rahul", "w-1/2"], ["Anita", "w-2/3"]].map(([n, w], i) => (
        <div key={n} className="flex items-center gap-2.5 text-xs">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[10px] font-semibold">{i + 1}</span>
          <div className="flex-1"><p>{n}</p><span className={cn("mt-1 block h-1.5 rounded-full bg-white/[0.08]", w)} /></div>
        </div>
      ))}
      <p className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground"><Check className="h-3 w-3 text-emerald-400" />Matched to “Product sync” invite</p>
    </div>
  );
}

function LanguageArt() {
  return (
    <div className="w-full max-w-[15rem] space-y-2 text-xs">
      <Row><span className="font-mono text-[10px] text-orange-400">14:02</span><span className="italic text-foreground/90">“main kal tak bhej dunga”</span></Row>
      <div className="flex justify-center text-muted-foreground">↓</div>
      <Row className="border-white/[0.1] bg-white/[0.05]"><span className="h-3.5 w-3.5 rounded border border-white/25" /><span className="flex-1">Send API docs to partners</span><span className="text-muted-foreground">Tomorrow</span></Row>
      <div className="flex justify-center gap-1.5 pt-1.5">{["EN", "HI", "Hinglish"].map((l) => <span key={l} className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-muted-foreground">{l}</span>)}</div>
    </div>
  );
}

function OwnersArt() {
  return (
    <div className="w-full max-w-[16rem] rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs">
      <div className="flex justify-between pb-2 text-[11px]"><span className="font-medium">Action items</span><span className="text-muted-foreground">1 of 3 done</span></div>
      {[["Finalize pricing page", "Priya · Wed", "13:48", true], ["Send API docs", "Rahul · Tomorrow", "14:02", false], ["Book design review", "Sam · Mon", "31:05", false]].map(([t, m, ts, d]) => (
        <div key={t as string} className="flex items-start gap-2 border-t border-white/[0.05] py-2">
          <span className={cn("mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center rounded border", d ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : "border-white/20")}>{d && <Check className="h-2 w-2" />}</span>
          <span className="flex-1"><span className={cn("block", d && "text-muted-foreground line-through")}>{t as string}</span><span className="text-[10px] text-muted-foreground">{m as string}</span></span>
          <span className="rounded bg-orange-400/10 px-1.5 py-0.5 font-mono text-[10px] text-orange-300">{ts as string}</span>
        </div>
      ))}
    </div>
  );
}

function SyncArt() {
  return (
    <div className="flex w-full max-w-[16rem] items-center justify-between">
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.05] text-foreground"><Check className="h-6 w-6" /></span>
      <span className="relative mx-2 h-px flex-1 bg-white/10"><span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-400 shadow-[0_0_12px_2px_hsl(25_95%_60%/0.5)]" /></span>
      <div className="grid grid-cols-2 gap-2">{["jira", "asana", "notion", "trello"].map((p) => <span key={p} className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2"><IntegrationIcon provider={p} size={22} className="rounded-md" /></span>)}</div>
    </div>
  );
}

function SearchArt() {
  return (
    <div className="w-full max-w-[16rem] rounded-xl border border-white/[0.08] bg-[#161616] text-xs">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2.5 text-muted-foreground"><Search className="h-3.5 w-3.5" />mobile release<kbd className="ml-auto rounded bg-white/[0.08] px-1 font-mono text-[10px]">⌘K</kbd></div>
      {[["Product sync", "Oct 14", "postpone the mobile release"], ["Launch review", "Oct 2", "mobile release needs QA sign-off"]].map(([m, d, q]) => (
        <div key={m} className="px-3 py-2">
          <p className="flex justify-between"><span className="font-medium">{m}</span><span className="text-muted-foreground">{d}</span></p>
          <p className="mt-0.5 truncate text-muted-foreground">{q.split("mobile release").map((s, i, a) => <span key={i}>{s}{i < a.length - 1 && <mark className="rounded bg-orange-400/20 px-0.5 text-orange-200">mobile release</mark>}</span>)}</p>
        </div>
      ))}
      <p className="border-t border-white/[0.06] px-3 py-2 text-[10px] text-muted-foreground">31 decisions · 0.2 seconds</p>
    </div>
  );
}

function SlackArt() {
  return (
    <div className="w-full max-w-[17rem] rounded-xl border border-white/[0.08] bg-[#1a1a1a] p-3.5 text-left text-xs shadow-xl">
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><IntegrationIcon provider="slack" size={16} className="rounded" />{BRAND.name} · now</div>
      <p className="mt-2.5 font-medium">Due tomorrow: Send API docs to partners</p>
      <p className="mt-1 text-muted-foreground">From Weekly product sync</p>
      <div className="mt-3 flex gap-1.5"><span className="rounded-md bg-emerald-600 px-2.5 py-1 font-medium text-white">Done</span><span className="rounded-md border border-white/15 px-2.5 py-1">Snooze</span><span className="rounded-md border border-white/15 px-2.5 py-1">Reassign</span></div>
    </div>
  );
}

function PhoneArt() {
  return (
    <div className="relative mt-12 h-[17rem] w-44 rounded-[2rem] border-[5px] border-[#2a2a2a] bg-[#0e0e0e] px-2.5 pt-7 text-left text-[10px] shadow-2xl">
      <span className="absolute left-1/2 top-2 h-3.5 w-14 -translate-x-1/2 rounded-full bg-black" />
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] pb-2 font-medium"><IntegrationIcon provider="whatsapp" size={14} className="rounded" />{BRAND.name}</div>
      <div className="mt-2.5 rounded-lg rounded-tl-none bg-[#1f2c26] p-2 leading-4">
        <p className="font-medium">Reminder: Finalize pricing page</p>
        <p className="mt-1 text-white/60">Due Wednesday · from Product sync</p>
        <p className="mt-1.5 text-emerald-300">Reply DONE or SNOOZE</p>
      </div>
      <div className="ml-auto mt-2 w-fit rounded-lg rounded-tr-none bg-[#2a3a31] px-2 py-1">DONE ✓</div>
    </div>
  );
}

function ReportArt() {
  const rows: [string, number][] = [["Priya", 92], ["Rahul", 78], ["Anita", 85]];
  return (
    <div className="w-full max-w-[17rem] rounded-xl border border-white/[0.08] bg-[#1a1a1a] p-3.5 text-left text-xs shadow-xl">
      <p className="flex items-center gap-2 text-[11px] text-muted-foreground"><Mail className="h-3.5 w-3.5" />Weekly follow-through report</p>
      <p className="mt-2.5 font-medium">23 of 27 promises kept</p>
      <ul className="mt-3 space-y-2">
        {rows.map(([n, p]) => <li key={n} className="flex items-center gap-2"><span className="w-10">{n}</span><span className="h-1.5 flex-1 rounded-full bg-white/[0.06]"><span className="block h-full rounded-full bg-sky-400/80" style={{ width: `${p}%` }} /></span><span className="w-8 text-right font-mono text-muted-foreground">{p}%</span></li>)}
      </ul>
      <p className="mt-3 flex items-center gap-1.5 rounded-md bg-amber-400/10 px-2 py-1.5 text-amber-300"><MessageSquare className="h-3 w-3" />1 task overdue by 48h</p>
    </div>
  );
}

/** Integration icons on a ring around the team, like a shared hub. */
function Orbit() {
  const icons = ["jira", "slack", "notion", "asana", "teams", "trello", "whatsapp", "google-calendar"];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[22rem]" aria-hidden>
      <div className="absolute inset-0 rounded-full border border-white/[0.07]" />
      <div className="absolute inset-[18%] rounded-full border border-white/[0.05]" />
      <div className="absolute inset-[30%] rounded-full bg-[radial-gradient(circle,hsl(25_95%_55%/0.14),transparent_70%)]" />
      <div className="lp-spin absolute inset-0">
        {icons.map((p, i) => {
          const a = (i / icons.length) * Math.PI * 2;
          return (
            <span key={p} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${50 + 50 * Math.cos(a)}%`, top: `${50 + 50 * Math.sin(a)}%` }}>
              <span className="lp-spin-rev grid h-11 w-11 place-items-center rounded-xl border border-white/[0.08] bg-[#1c1c1c] shadow-lg"><IntegrationIcon provider={p} size={22} className="rounded-md" /></span>
            </span>
          );
        })}
      </div>
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 -space-x-2">
        {[["P", "hsl(200 35% 38%)"], ["R", "hsl(25 40% 38%)"], ["A", "hsl(150 30% 32%)"]].map(([c, bg]) => <span key={c} className="grid h-11 w-11 place-items-center rounded-full text-sm font-semibold ring-4 ring-[#151515]" style={{ background: bg }}>{c}</span>)}
      </div>
    </div>
  );
}
