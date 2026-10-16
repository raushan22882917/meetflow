import Link from "next/link";
import { Logo } from "../logo";
import { ctaClass } from "../ui/button";
import { MobileMenu } from "./mobile-menu";

const LINKS: [string, string][] = [["/#features", "Features"], ["/connect", "Integrations"], ["/pricing", "Pricing"], ["/guides", "Guides"], ["/docs", "Docs"]];

/** Floating, bordered, blurred bar — the page's only chrome on marketing screens. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-4 pt-4">
      <div className="relative mx-auto flex max-w-5xl items-center justify-between rounded-2xl border border-border bg-background/70 px-4 py-2.5 backdrop-blur-xl">
        <Link href="/" aria-label="Promisely home" className="px-1"><Logo size={26} /></Link>
        <nav className="hidden items-center gap-1 text-sm md:flex">
          {LINKS.map(([href, label]) => <Link key={href} href={href} className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground">{label}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">Log in</Link>
          <Link href="/signup" className={ctaClass("primary")}>Sign up free</Link>
        </div>
        <MobileMenu links={LINKS} />
      </div>
    </header>
  );
}

export function SiteFooter() {
  const col = "space-y-2 text-sm text-muted-foreground";
  return (
    <footer className="border-t border-border py-14">
      <div className="mx-auto grid max-w-5xl gap-10 px-6 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div><Logo size={24} /><p className="mt-3 max-w-xs text-sm text-muted-foreground">Meetings that finish their own work. Encrypted at rest, consent notices built in, GDPR &amp; DPDP friendly.</p></div>
        <div className={col}><div className="eyebrow mb-3">Product</div><Link className="block hover:text-foreground" href="/#features">Features</Link><Link className="block hover:text-foreground" href="/connect">Integrations</Link><Link className="block hover:text-foreground" href="/pricing">Pricing</Link><Link className="block hover:text-foreground" href="/guides">Guides</Link><Link className="block hover:text-foreground" href="/docs">Docs &amp; API</Link></div>
        <div className={col}><div className="eyebrow mb-3">Legal</div><Link className="block hover:text-foreground" href="/privacy">Privacy</Link><Link className="block hover:text-foreground" href="/terms">Terms</Link></div>
        <div className={col}><div className="eyebrow mb-3">Account</div><Link className="block hover:text-foreground" href="/login">Log in</Link><Link className="block hover:text-foreground" href="/signup">Sign up</Link></div>
      </div>
      <p className="mt-12 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Promisely</p>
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
