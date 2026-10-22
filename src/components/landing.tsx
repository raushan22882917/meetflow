import Link from "next/link";
import { ArrowRight, Check, Clock, MessageSquare, Search, Video } from "lucide-react";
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
        <section className="hero-glow relative overflow-hidden px-4 pb-6 pt-12 text-center sm:pt-16">
          <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          <div className="relative mx-auto max-w-3xl">
            <Link href="/docs#mcp" className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-1.5 text-sm text-foreground/90 hover:bg-card">New: MCP server for Claude &amp; Cursor <ArrowRight className="h-3.5 w-3.5" /></Link>
            <h1 className="font-display mt-6 text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">Every promise made in a meeting gets done.</h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">{BRAND.name} is an AI meeting follow-up tool. It finds the action items in your meetings, gives each an owner and a deadline, puts them in Jira, Asana, Trello, Notion or your tool of choice, and reminds people until they&apos;re done. Works in English, Hindi and Hinglish.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className={ctaClass("primary", "lg")}>Start free</Link>
              <Link href="/#how" className={ctaClass("outline", "lg")}>See how it works</Link>
            </div>
            <p className="mt-5 text-sm text-muted-foreground">Free for 5 meetings a month · no card needed</p>
          </div>

          <figure className="relative mx-auto mt-12 max-w-5xl overflow-hidden rounded-2xl border border-border bg-card/70 text-left shadow-2xl">
            <figcaption className="flex items-center justify-between border-b border-border px-5 py-3.5 text-sm"><span className="font-medium">Weekly product sync <span className="ml-2 text-muted-foreground">4 tasks found</span></span><span className="eyebrow">Example</span></figcaption>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-left"><tr className="border-b border-border text-xs text-muted-foreground">{["Owner", "Task", "Due", "Priority", "From the transcript", "Status"].map((h) => <th key={h} scope="col" className="px-5 py-2.5 font-normal">{h}</th>)}</tr></thead>
                <tbody>{sample.map((t) => (
                  <tr key={t.task} className="border-b border-border/70 last:border-0">
                    <td className="px-5 py-3"><span className="flex items-center gap-2"><Av c={t.who} />{t.name}</span></td>
                    <td className="px-5 py-3 font-medium">{t.task}</td>
                    <td className="px-5 py-3 text-muted-foreground">{t.due}</td>
                    <td className="px-5 py-3"><Badge tone={t.prio[1] as "red"}>{t.prio[0]}</Badge></td>
                    <td className="px-5 py-3 text-muted-foreground">{t.src}</td>
                    <td className="px-5 py-3"><Badge tone={t.status[1] as "green"}>{t.status[0]}</Badge></td>
                  </tr>))}</tbody>
              </table>
            </div>
          </figure>
        </section>

        {/* WHAT IS IT: the quotable definition */}
        <section className="mx-auto max-w-4xl px-6 py-16" aria-labelledby="what">
          <p className="eyebrow">What is {BRAND.name}?</p>
          <h2 id="what" className="font-display mt-3 text-3xl leading-tight sm:text-4xl">An AI meeting follow-up tool, not just a notetaker</h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{BRAND.definition}</p>
          <dl className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
            {facts.map(([n, l]) => <div key={l} className="rounded-2xl border border-border bg-card/50 p-5"><dt className="font-display text-3xl">{n}</dt><dd className="mt-1 text-sm text-muted-foreground">{l}</dd></div>)}
          </dl>
        </section>

        {/* WORKS WITH */}
        <section className="px-6 pb-14 text-center" aria-label="Supported tools">
          <p className="eyebrow">Works with the tools your team already uses</p>
          <ul className="mx-auto mt-6 flex max-w-4xl flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground">{tools.map((t) => <li key={t.key} className="flex items-center gap-2"><IntegrationIcon provider={t.key} size={28} className="rounded-lg" />{t.label}</li>)}</ul>
          <p className="mt-6 text-sm"><Link href="/connect" className="text-foreground underline underline-offset-4">See every integration</Link></p>
        </section>

        {/* HOW IT WORKS */}
        <section id="how" className="mx-auto max-w-5xl px-6 py-16" aria-labelledby="how-h">
          <p className="eyebrow">How it works</p>
          <h2 id="how-h" className="font-display mt-3 max-w-2xl text-4xl sm:text-5xl">From a meeting to a finished task in three steps</h2>
          <p className="mt-4 max-w-2xl text-muted-foreground">Capture the meeting, approve what the AI found, and let the system follow up in the tools your team already uses.</p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="card-glass flex flex-col p-5">
              <div className="flex-1 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                <div className="flex items-center gap-2 text-muted-foreground"><Video className="h-3.5 w-3.5" />Google Meet · live</div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><Dot ok />{BRAND.name} Notetaker joined <Badge tone="green" className="ml-auto">recording</Badge></div>
                <div className="rounded-md border border-border bg-card/60 px-2.5 py-2 text-muted-foreground">Recording notice posted in chat</div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><Dot />Transcribing · 3 speakers <Badge tone="blue" className="ml-auto">hi · en</Badge></div>
              </div>
              <h3 className="mt-5 text-sm font-medium">1. Capture the meeting</h3>
              <p className="mt-1 text-sm text-muted-foreground">A bot joins Google Meet, Zoom or Teams under a visible name and posts a recording notice. Or paste a transcript, or upload audio.</p>
            </div>
            <div className="card-glass flex flex-col p-5">
              <div className="flex-1 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                {[["Finalize pricing page", "Priya · Wed"], ["Send API docs to partners", "Rahul · Tomorrow"]].map(([a, b]) => <div key={a} className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a}</span><span className="text-muted-foreground">{b}</span></span><span className="rounded-md bg-emerald-400/15 px-2 py-1 text-emerald-300"><Check className="h-3 w-3" /></span></div>)}
                <div className="flex items-center gap-2 rounded-md border border-amber-400/20 bg-amber-400/10 px-2.5 py-2 text-amber-300">Talk to legal · <span>no owner, review</span></div>
              </div>
              <h3 className="mt-5 text-sm font-medium">2. Approve in one click</h3>
              <p className="mt-1 text-sm text-muted-foreground">Every task shows the exact quote and a confidence score. Unclear owners and dates are flagged for you, never guessed.</p>
            </div>
            <div className="card-glass flex flex-col p-5">
              <div className="flex-1 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                {[["Jira", "OPS-142 created"], ["Notion", "Row added to Tasks"], ["Asana", "Task assigned to Priya"]].map(([a, b]) => <div key={a} className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 py-2"><IntegrationIcon provider={a.toLowerCase()} size={22} className="rounded-md" /><span className="flex-1"><span className="font-medium">{a}</span> <span className="text-muted-foreground">{b}</span></span><Dot ok /></div>)}
              </div>
              <h3 className="mt-5 text-sm font-medium">3. Synced and followed up</h3>
              <p className="mt-1 text-sm text-muted-foreground">Tasks land in your tool. Mark one done there and it&apos;s done here, and reminders stop.</p>
            </div>
          </div>
        </section>

        <SystemFlow />
        <BotDemo />

        {/* FOLLOW-THROUGH */}
        <section id="features" className="mx-auto max-w-5xl px-6 py-16" aria-labelledby="feat-h">
          <p className="eyebrow">Follow-through</p>
          <h2 id="feat-h" className="font-display mt-3 max-w-2xl text-4xl sm:text-5xl">Reminders with manners, escalation with context</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="card-glass p-6">
              <div className="rounded-xl border border-border bg-background/60 p-4 text-sm">
                <div className="flex items-center gap-2 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />Slack · direct message</div>
                <p className="mt-3 font-medium">⏰ Due tomorrow: Send API docs to partners</p>
                <p className="mt-1 text-xs text-muted-foreground">“main kal tak bhej dunga” · Weekly product sync</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">✓ Done</span><span className="rounded-md border border-border px-3 py-1.5">Snooze 24h</span><span className="rounded-md border border-border px-3 py-1.5">Reassign</span><span className="rounded-md border border-border px-3 py-1.5">Need help</span></div>
              </div>
              <h3 className="mt-5 font-medium">Reminders where your team already talks</h3>
              <p className="mt-1 text-sm text-muted-foreground">Slack, Microsoft Teams, WhatsApp or email. Working hours, quiet hours and time zones are respected.</p>
            </div>
            <div className="card-glass p-6">
              <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4 text-xs">
                {[["24h before due", "Reminder sent", "green"], ["Due date", "Reminder sent", "green"], ["Overdue +1 day", "Owner nudged", "blue"], ["Overdue +48h", "Organizer alerted", "amber"]].map(([a, b, t]) => <div key={a} className="flex items-center gap-3 rounded-md border border-border bg-card/60 px-3 py-2"><Clock className="h-3.5 w-3.5 text-muted-foreground" /><span className="flex-1">{a}</span><Badge tone={t as "green"}>{b}</Badge></div>)}
              </div>
              <h3 className="mt-5 font-medium">Escalates before it slips</h3>
              <p className="mt-1 text-sm text-muted-foreground">Overdue tasks nudge the owner, then notify the organizer. A weekly report shows promises made versus kept, by person.</p>
            </div>
            <div className="card-glass p-6">
              <div className="rounded-xl border border-border bg-background/60 p-4 text-xs">
                <div className="flex items-center gap-2 rounded-md border border-border bg-card/60 px-3 py-2 text-muted-foreground"><Search className="h-3.5 w-3.5" />What did we decide about the mobile release?</div>
                <p className="mt-3 text-foreground/90">“Postpone the mobile release to next month” · Anita, Weekly product sync</p>
              </div>
              <h3 className="mt-5 font-medium">A decision log you can search</h3>
              <p className="mt-1 text-sm text-muted-foreground">Every decision from every meeting, with who decided and where. Assistants can query it too through the MCP server.</p>
            </div>
            <div className="card-glass p-6">
              <pre className="overflow-x-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-xs leading-relaxed text-muted-foreground"><code>{`curl ${"$"}APP/api/v1/tasks \\
  -H "Authorization: Bearer af_…" \\
  -d '{"title":"Send Q4 deck",
       "owner_email":"priya@acme.com",
       "due_date":"2026-11-02"}'`}</code></pre>
              <h3 className="mt-5 font-medium">Built to be built on</h3>
              <p className="mt-1 text-sm text-muted-foreground">A REST API with an OpenAPI spec, signed webhooks, an MCP server and a calendar feed. Zapier, Make and n8n work through the webhooks and API.</p>
            </div>
          </div>
        </section>

        {/* GUIDES */}
        <section className="mx-auto max-w-5xl px-6 py-12" aria-labelledby="guides-h">
          <p className="eyebrow">Guides</p>
          <h2 id="guides-h" className="font-display mt-3 text-3xl sm:text-4xl">Run better meetings</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {GUIDES.slice(0, 3).map((g) => <Link key={g.slug} href={`/guides/${g.slug}`} className="rounded-2xl border border-border bg-card/50 p-5 transition-colors hover:bg-card"><h3 className="font-medium">{g.h1}</h3><p className="mt-2 text-sm text-muted-foreground">{g.description}</p></Link>)}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-6 py-16" aria-labelledby="faq-h">
          <p className="eyebrow text-center">Questions</p>
          <h2 id="faq-h" className="font-display mt-3 text-center text-4xl sm:text-5xl">Frequently asked questions</h2>
          <div className="mt-10"><FaqList items={FAQS} /></div>
        </section>

        {/* CTA */}
        <section className="px-6 pb-24 pt-8 text-center">
          <div className="hero-glow mx-auto max-w-4xl rounded-3xl border border-border bg-card/50 px-6 py-16">
            <h2 className="font-display text-4xl sm:text-5xl">Stop chasing. Start finishing.</h2>
            <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Set up in a couple of minutes. Your first five meetings each month are free.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/signup" className={ctaClass("primary", "lg")}>Create free account</Link><Link href="/pricing" className={ctaClass("outline", "lg")}>See pricing</Link></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
