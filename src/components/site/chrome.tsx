import Link from "next/link";
import { Logo } from "../logo";
import { ctaClass } from "../ui/button";
import { ArrowRight } from "lucide-react";
import { MobileMenu } from "./mobile-menu";
import { HeaderShell, NavLinks } from "./header-shell";

const LINKS: [string, string][] = [["/#features", "Features"], ["/connect", "Integrations"], ["/pricing", "Pricing"], ["/guides", "Guides"], ["/docs", "Docs"]];

/** Floating bar: transparent over the hero, a blurred surface once the page scrolls. */
export function SiteHeader() {
  return (
    <HeaderShell>
      <Link href="/" aria-label="Notemaker home" className="rounded-lg px-1 py-1"><Logo size={26} /></Link>
      <NavLinks links={LINKS} />
      <div className="hidden items-center gap-1.5 md:flex">
        <Link href="/login" className="rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">Log in</Link>
        <Link href="/signup" className={`${ctaClass("primary")} group gap-1.5 rounded-full`}>Sign up free <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
      </div>
      <MobileMenu links={LINKS} />
    </HeaderShell>
  );
}

const FOOTER: [string, [string, string][]][] = [
  ["Product", [["/#features", "Features"], ["/#how", "How it works"], ["/connect", "Integrations"], ["/pricing", "Pricing"]]],
  ["Resources", [["/guides", "Guides"], ["/docs", "Docs & API"], ["/docs#mcp", "MCP server"], ["/status", "Status"]]],
  ["Company", [["/privacy", "Privacy"], ["/terms", "Terms"], ["/login", "Log in"], ["/signup", "Sign up"]]],
];

export function SiteFooter() {
  return (
    <footer className="relative mt-8 border-t border-border">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" aria-hidden />
      <div className="mx-auto grid max-w-5xl grid-cols-3 gap-x-6 gap-y-10 px-6 py-14 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="col-span-3 lg:col-span-1">
          <Logo size={26} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">Meetings that finish their own work. Encrypted at rest, consent notices built in, GDPR &amp; DPDP friendly.</p>
          <Link href="/status" className="mt-5 inline-flex items-center gap-2 rounded-full border border-border bg-card/50 px-3 py-1 text-xs text-muted-foreground hover:text-foreground">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
            System status
          </Link>
        </div>
        {FOOTER.map(([title, items]) => (
          <div key={title}>
            <div className="eyebrow mb-4">{title}</div>
            <ul className="space-y-2.5 text-sm">{items.map(([href, label]) => <li key={href}><Link className="text-muted-foreground transition-colors hover:text-foreground" href={href}>{label}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} Notemaker. All rights reserved.</p>
          <p>English · हिन्दी · Hinglish</p>
        </div>
      </div>
    </footer>
  );
}

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="hero-glow relative hidden flex-col justify-between border-r border-border bg-sidebar p-12 lg:flex">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
        <Link href="/" className="relative"><Logo size={30} /></Link>
        <div className="relative">
          <p className="font-display text-5xl leading-[1.05]">Every promise made in a meeting gets done.</p>
          <ul className="mt-8 space-y-3 text-sm text-muted-foreground">
            {["Tasks, owners and deadlines extracted automatically", "Synced to Jira, Notion, GitHub, Linear and more", "Follow-ups on Slack, WhatsApp or email until it's done", "Hindi, Hinglish and English"].map((t) => <li key={t} className="flex gap-3"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-border bg-muted/50 text-[10px] text-foreground">✓</span>{t}</li>)}
          </ul>
        </div>
        <p className="eyebrow relative">Encrypted at rest</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-8 inline-block lg:hidden"><Logo size={28} /></Link>
          <h1 className="font-display text-4xl">{title}</h1>
          <p className="mb-7 mt-2 text-sm text-muted-foreground">{sub}</p>
          {children}
        </div>
      </div>
    </main>
  );
}
