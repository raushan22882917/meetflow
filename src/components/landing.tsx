import Link from "next/link";
import { ArrowRight, Bell, Check, Clock, Code2, Globe2, MessageSquare, Search, ShieldCheck, Sparkles, Video, Zap } from "lucide-react";
import { SiteFooter, SiteHeader } from "./site/chrome";
import { ctaClass } from "./ui/button";
import { Badge } from "./ui/badge";
import { FaqList } from "./seo/faq-list";
import { JsonLd } from "./seo/json-ld";
import { FAQS } from "@/lib/content/faq";
import { GUIDES } from "@/lib/content/guides";
import { BRAND } from "@/lib/brand";
import { IntegrationIcon } from "./integration-icons";
import { BotDemo, SystemFlow } from "./landing-motion";
import { enabledCatalog } from "@/lib/integrations/enabled";
import { faqLd, softwareLd } from "@/lib/seo";

const tools: { key: string; label: string }[] = [...enabledCatalog().map((c) => ({ key: c.provider, label: c.label })), { key: "meet", label: "Google Meet" }, { key: "zoom", label: "Zoom" }];

const sample = [
  { who: "P", name: "Priya", task: "Finalize pricing page", due: "Wed", prio: ["High", "red"], src: "“I'll finalize it by Wednesday”", status: ["Approved", "green"] },
  { who: "R", name: "Rahul", task: "Send revised API docs to partners", due: "Tomorrow", prio: ["Medium", "blue"], src: "“main kal tak bhej dunga”", status: ["Synced · Jira", "violet"] },
  { who: "R", name: "Rahul", task: "Investigate failing webhook retries", due: "Thu", prio: ["High", "red"], src: "“check kar lena, Thursday tak”", status: ["Approved", "green"] },
  { who: "?", name: "Needs owner", task: "Talk to legal about data retention", due: "—", prio: ["Medium", "blue"], src: "“someone needs to talk to legal”", status: ["Needs review", "amber"] },
] as const;

const facts: [string, string][] = [["10", "task tools synced both ways"], ["6 + email", "chat channels for reminders"], ["3", "languages: English, Hindi, Hinglish"], ["1 call", "per meeting for AI extraction"]];

const Av = ({ c }: { c: string }) => <span className="grid h-5 w-5 place-items-center rounded-md bg-foreground text-[10px] font-bold text-background">{c}</span>;
const Dot = ({ ok }: { ok?: boolean }) => <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-400" : "bg-amber-400"}`} />;

export function Landing() {
  return (
    <div className="bg-background text-foreground">
      <JsonLd data={[softwareLd(), faqLd(FAQS)]} />
      <SiteHeader />
      <main>
        {/* HERO */}
        <section className="relative overflow-hidden px-4 pb-10 pt-14 text-center sm:pt-20">
          <div className="hero-spotlight pointer-events-none absolute inset-0" aria-hidden />
          <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[640px] opacity-70 [mask-image:radial-gradient(60%_70%_at_50%_0%,black,transparent)]" aria-hidden />
          <div className="relative mx-auto max-w-3xl">
            <Link href="/docs#mcp" className="group inline-flex items-center gap-2 rounded-full border border-border bg-card/70 py-1 pl-1 pr-3.5 text-sm text-foreground/90 shadow-soft backdrop-blur transition-colors hover:border-foreground/20 hover:bg-card">
              <span className="rounded-full bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background">New</span>
              MCP server for Claude &amp; Cursor <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <h1 className="font-display mt-7 [text-wrap:balance] text-[2.75rem] leading-[1.04] sm:text-6xl lg:text-[5.25rem]">Every promise made in a meeting <span className="hero-text-shine">gets done.</span></h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{BRAND.name} is an AI meeting follow-up tool. It finds the action items in your meetings, gives each an owner and a deadline, puts them in Jira, Asana, Trello, Notion or your tool of choice, and reminds people until they&apos;re done. Works in English, Hindi and Hinglish.</p>
            <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <Link href="/signup" className={`${ctaClass("primary", "lg")} group gap-2 shadow-[0_8px_30px_-8px_hsl(0_0%_100%/0.35)]`}>Start free <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
              <Link href="/#how" className={ctaClass("outline", "lg")}>See how it works</Link>
            </div>
            <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {["Free for 5 meetings a month", "No card needed", "Set up in 2 minutes"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden />{t}</li>)}
            </ul>
          </div>

          <figure className="hero-frame relative mx-auto mt-14 max-w-5xl text-left">
            <div className="relative overflow-hidden rounded-[15px] bg-card">
              <div className="flex items-center gap-3 border-b border-border bg-background/40 px-4 py-3">
                <span className="hidden gap-1.5 sm:flex" aria-hidden><span className="h-2.5 w-2.5 rounded-full bg-white/15" /><span className="h-2.5 w-2.5 rounded-full bg-white/15" /><span className="h-2.5 w-2.5 rounded-full bg-white/15" /></span>
                <figcaption className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium">Weekly product sync</span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">Google Meet · 32 min · hi · en</span>
                  <Badge tone="green" className="gap-1"><Sparkles className="h-3 w-3" aria-hidden />4 tasks found</Badge>
                </figcaption>
                <span className="eyebrow hidden sm:inline">Example</span>
              </div>
              {/* Desktop: table */}
              <div className="hidden md:block">
                <table className="w-full text-sm">
                  <thead className="text-left"><tr className="border-b border-border text-xs text-muted-foreground">{["Owner", "Task", "Due", "Priority", "From the transcript", "Status"].map((h) => <th key={h} scope="col" className="px-5 py-2.5 font-normal">{h}</th>)}</tr></thead>
                  <tbody>{sample.map((t) => (
                    <tr key={t.task} className="border-b border-border/70 transition-colors last:border-0 hover:bg-white/[0.025]">
                      <td className="px-5 py-3.5"><span className="flex items-center gap-2 whitespace-nowrap"><Av c={t.who} />{t.name}</span></td>
                      <td className="px-5 py-3.5 font-medium">{t.task}</td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-muted-foreground">{t.due}</td>
                      <td className="px-5 py-3.5"><Badge tone={t.prio[1] as "red"}>{t.prio[0]}</Badge></td>
                      <td className="px-5 py-3.5 italic text-muted-foreground">{t.src}</td>
                      <td className="px-5 py-3.5"><Badge tone={t.status[1] as "green"} className="whitespace-nowrap">{t.status[0]}</Badge></td>
                    </tr>))}</tbody>
                </table>
              </div>
              {/* Phone: stacked cards */}
              <ul className="divide-y divide-border md:hidden">{sample.map((t) => (
                <li key={t.task} className="space-y-2 px-4 py-3.5 text-sm">
                  <div className="flex items-start justify-between gap-3"><span className="font-medium">{t.task}</span><Badge tone={t.status[1] as "green"} className="shrink-0">{t.status[0]}</Badge></div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground"><span className="flex items-center gap-1.5 text-foreground"><Av c={t.who} />{t.name}</span><span>Due {t.due}</span><Badge tone={t.prio[1] as "red"}>{t.prio[0]}</Badge></div>
                  <p className="text-xs italic text-muted-foreground">{t.src}</p>
                </li>))}</ul>
            </div>
          </figure>
        </section>

        {/* WHAT IS IT: the quotable definition */}
        <section className="mx-auto max-w-4xl px-6 py-16" aria-labelledby="what">
          <p className="eyebrow section-eyebrow">What is {BRAND.name}?</p>
          <h2 id="what" className="font-display mt-3 text-3xl leading-tight sm:text-4xl">An AI meeting follow-up tool, not just a notetaker</h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{BRAND.definition}</p>
          <dl className="mt-10 grid grid-cols-2 overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-4" style={{ gap: 1 }}>
            {facts.map(([n, l]) => <div key={l} className="flex flex-col-reverse bg-card/90 p-5 sm:p-6"><dt className="mt-1 text-sm text-muted-foreground">{l}</dt><dd className="font-display text-3xl sm:text-4xl">{n}</dd></div>)}
          </dl>
        </section>

        {/* WORKS WITH */}
        <section className="px-6 pb-14 text-center" aria-label="Supported tools">
          <p className="eyebrow">Works with the tools your team already uses</p>
          <ul className="mx-auto mt-7 flex max-w-4xl flex-wrap justify-center gap-2.5 text-sm text-muted-foreground">{tools.map((t) => <li key={t.key} className="flex items-center gap-2 rounded-full border border-border bg-card/50 py-1.5 pl-1.5 pr-3.5 transition-colors hover:border-foreground/20 hover:text-foreground"><IntegrationIcon provider={t.key} size={24} className="rounded-full" />{t.label}</li>)}</ul>
          <p className="mt-7 text-sm"><Link href="/connect" className="group inline-flex items-center gap-1.5 text-foreground underline-offset-4 hover:underline">See every integration <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link></p>
        </section>

        <div className="section-rule mx-auto max-w-5xl" aria-hidden />
        {/* HOW IT WORKS */}
        <section id="how" className="mx-auto max-w-5xl px-6 py-16" aria-labelledby="how-h">
          <p className="eyebrow section-eyebrow">How it works</p>
          <h2 id="how-h" className="font-display mt-3 max-w-2xl text-4xl sm:text-5xl">From a meeting to a finished task in three steps</h2>
          <p className="mt-4 max-w-2xl text-muted-foreground">Capture the meeting, approve what the AI found, and let the system follow up in the tools your team already uses.</p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="card-glass card-lift flex flex-col p-5">
              <div className="flex-1 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                <div className="flex items-center gap-2 text-muted-foreground"><Video className="h-3.5 w-3.5" />Google Meet · live</div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><Dot ok />{BRAND.name} Notetaker joined <Badge tone="green" className="ml-auto">recording</Badge></div>
                <div className="rounded-md border border-border bg-card/60 px-2.5 py-2 text-muted-foreground">Recording notice posted in chat</div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><Dot />Transcribing · 3 speakers <Badge tone="blue" className="ml-auto">hi · en</Badge></div>
              </div>
              <h3 className="mt-5 flex items-center gap-2.5 font-medium"><span className="grid h-6 w-6 place-items-center rounded-full border border-border bg-background font-mono text-[11px]">1</span>Capture the meeting</h3>
              <p className="mt-1 text-sm text-muted-foreground">A bot joins Google Meet, Zoom or Teams under a visible name and posts a recording notice. Or paste a transcript, or upload audio.</p>
            </div>
            <div className="card-glass card-lift flex flex-col p-5">
              <div className="flex-1 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                {[["Finalize pricing page", "Priya · Wed"], ["Send API docs to partners", "Rahul · Tomorrow"]].map(([a, b]) => <div key={a} className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a}</span><span className="text-muted-foreground">{b}</span></span><span className="rounded-md bg-emerald-400/15 px-2 py-1 text-emerald-300"><Check className="h-3 w-3" /></span></div>)}
                <div className="flex items-center gap-2 rounded-md border border-amber-400/20 bg-amber-400/10 px-2.5 py-2 text-amber-300">Talk to legal · <span>no owner, review</span></div>
              </div>
              <h3 className="mt-5 flex items-center gap-2.5 font-medium"><span className="grid h-6 w-6 place-items-center rounded-full border border-border bg-background font-mono text-[11px]">2</span>Approve in one click</h3>
              <p className="mt-1 text-sm text-muted-foreground">Every task shows the exact quote and a confidence score. Unclear owners and dates are flagged for you, never guessed.</p>
            </div>
            <div className="card-glass card-lift flex flex-col p-5">
              <div className="flex-1 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                {[["Jira", "OPS-142 created"], ["Notion", "Row added to Tasks"], ["Asana", "Task assigned to Priya"]].map(([a, b]) => <div key={a} className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><IntegrationIcon provider={a.toLowerCase()} size={22} className="rounded-md" /><span className="flex-1"><span className="font-medium">{a}</span> <span className="text-muted-foreground">{b}</span></span><Dot ok /></div>)}
              </div>
              <h3 className="mt-5 flex items-center gap-2.5 font-medium"><span className="grid h-6 w-6 place-items-center rounded-full border border-border bg-background font-mono text-[11px]">3</span>Synced and followed up</h3>
              <p className="mt-1 text-sm text-muted-foreground">Tasks land in your tool. Mark one done there and it&apos;s done here, and reminders stop.</p>
            </div>
          </div>
        </section>

        <div className="section-rule mx-auto max-w-5xl" aria-hidden />
        <SystemFlow />
        <BotDemo />

        <div className="section-rule mx-auto max-w-5xl" aria-hidden />
        {/* FOLLOW-THROUGH */}
        <section id="features" className="mx-auto max-w-5xl px-6 py-16" aria-labelledby="feat-h">
          <p className="eyebrow section-eyebrow">Follow-through</p>
          <h2 id="feat-h" className="font-display mt-3 max-w-2xl text-4xl sm:text-5xl">Reminders with manners, escalation with context</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="card-glass card-lift p-6">
              <div className="rounded-xl border border-border bg-background/60 p-4 text-sm">
                <div className="flex items-center gap-2 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />Slack · direct message</div>
                <p className="mt-3 font-medium">⏰ Due tomorrow: Send API docs to partners</p>
                <p className="mt-1 text-xs text-muted-foreground">“main kal tak bhej dunga” · Weekly product sync</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">✓ Done</span><span className="rounded-md border border-border px-3 py-1.5">Snooze 24h</span><span className="rounded-md border border-border px-3 py-1.5">Reassign</span><span className="rounded-md border border-border px-3 py-1.5">Need help</span></div>
              </div>
              <h3 className="mt-5 flex items-center gap-2 font-medium"><Bell className="h-4 w-4 text-muted-foreground" aria-hidden />Reminders where your team already talks</h3>
              <p className="mt-1 text-sm text-muted-foreground">Slack, Microsoft Teams, WhatsApp or email. Working hours, quiet hours and time zones are respected.</p>
            </div>
            <div className="card-glass card-lift p-6">
              <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4 text-xs">
                {[["24h before due", "Reminder sent", "green"], ["Due date", "Reminder sent", "green"], ["Overdue +1 day", "Owner nudged", "blue"], ["Overdue +48h", "Organizer alerted", "amber"]].map(([a, b, t]) => <div key={a} className="flex items-center gap-3 rounded-md border border-border bg-card/60 px-3 py-2"><Clock className="h-3.5 w-3.5 text-muted-foreground" /><span className="flex-1">{a}</span><Badge tone={t as "green"}>{b}</Badge></div>)}
              </div>
              <h3 className="mt-5 flex items-center gap-2 font-medium"><Zap className="h-4 w-4 text-muted-foreground" aria-hidden />Escalates before it slips</h3>
              <p className="mt-1 text-sm text-muted-foreground">Overdue tasks nudge the owner, then notify the organizer. A weekly report shows promises made versus kept, by person.</p>
            </div>
            <div className="card-glass card-lift p-6">
              <div className="rounded-xl border border-border bg-background/60 p-4 text-xs">
                <div className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-3 py-2 text-muted-foreground"><Search className="h-3.5 w-3.5" />What did we decide about the mobile release?</div>
                <p className="mt-3 text-foreground/90">“Postpone the mobile release to next month” · Anita, Weekly product sync</p>
              </div>
              <h3 className="mt-5 flex items-center gap-2 font-medium"><Search className="h-4 w-4 text-muted-foreground" aria-hidden />A decision log you can search</h3>
              <p className="mt-1 text-sm text-muted-foreground">Every decision from every meeting, with who decided and where. Assistants can query it too through the MCP server.</p>
            </div>
            <div className="card-glass card-lift p-6">
              <pre className="overflow-x-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-xs leading-relaxed text-muted-foreground"><code>{`curl ${"$"}APP/api/v1/tasks \\
  -H "Authorization: Bearer af_…" \\
  -d '{"title":"Send Q4 deck",
       "owner_email":"priya@acme.com",
       "due_date":"2026-11-02"}'`}</code></pre>
              <h3 className="mt-5 flex items-center gap-2 font-medium"><Code2 className="h-4 w-4 text-muted-foreground" aria-hidden />Built to be built on</h3>
              <p className="mt-1 text-sm text-muted-foreground">A REST API with an OpenAPI spec, signed webhooks, an MCP server and a calendar feed. Zapier, Make and n8n work through the webhooks and API.</p>
            </div>
          </div>
        </section>

        {/* TRUST */}
        <section className="mx-auto max-w-5xl px-6 py-8" aria-label="Security and privacy">
          <ul className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
            {([[ShieldCheck, "Encrypted at rest", "Tokens and transcripts are encrypted; you control retention."], [Video, "Consent built in", "The bot joins under its own name and posts a recording notice."], [Globe2, "GDPR & DPDP friendly", "Export or delete your data any time from Settings."]] as const).map(([I, h, d]) => (
              <li key={h} className="flex gap-3 bg-card/90 p-5"><I className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden /><div><p className="text-sm font-medium">{h}</p><p className="mt-1 text-sm text-muted-foreground">{d}</p></div></li>
            ))}
          </ul>
        </section>

        {/* GUIDES */}
        <section className="mx-auto max-w-5xl px-6 py-12" aria-labelledby="guides-h">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow section-eyebrow">Guides</p>
              <h2 id="guides-h" className="font-display mt-3 text-3xl sm:text-4xl">Run better meetings</h2>
            </div>
            <Link href="/guides" className="group inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">All guides <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {GUIDES.slice(0, 3).map((g) => <Link key={g.slug} href={`/guides/${g.slug}`} className="card-lift group flex flex-col rounded-2xl border border-border bg-card/50 p-5 hover:bg-card"><h3 className="font-medium">{g.h1}</h3><p className="mt-2 flex-1 text-sm text-muted-foreground">{g.description}</p><span className="mt-4 inline-flex items-center gap-1 text-sm text-foreground/80 group-hover:text-foreground">Read guide <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span></Link>)}
          </div>
        </section>

        <div className="section-rule mx-auto max-w-5xl" aria-hidden />
        {/* FAQ */}
        <section id="faq" className="mx-auto grid max-w-5xl gap-10 px-6 py-20 lg:grid-cols-[1fr_1.6fr]" aria-labelledby="faq-h">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="eyebrow section-eyebrow">Questions</p>
            <h2 id="faq-h" className="font-display mt-3 text-4xl sm:text-5xl">Frequently asked questions</h2>
            <p className="mt-4 text-muted-foreground">Can&apos;t find what you need? The docs cover setup, the API and every integration.</p>
            <Link href="/docs" className="group mt-6 inline-flex items-center gap-1.5 text-sm text-foreground underline-offset-4 hover:underline">Read the docs <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
          </div>
          <FaqList items={FAQS} />
        </section>

        {/* CTA */}
        <section className="px-6 pb-24 pt-8 text-center">
          <div className="hero-frame mx-auto max-w-4xl"><div className="hero-spotlight relative overflow-hidden rounded-[15px] bg-card px-6 py-16 sm:py-20">
            <div className="bg-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(60%_80%_at_50%_0%,black,transparent)]" aria-hidden />
            <div className="relative">
            <h2 className="font-display text-4xl sm:text-5xl">Stop chasing. Start finishing.</h2>
            <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Set up in a couple of minutes. Your first five meetings each month are free.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/signup" className={`${ctaClass("primary", "lg")} group gap-2`}>Create free account <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link><Link href="/pricing" className={ctaClass("outline", "lg")}>See pricing</Link></div>
            </div>
          </div></div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
