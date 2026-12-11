import { SiteFooter, SiteHeader } from "./chrome";

export const COMPANY = () => process.env.COMPANY_NAME || "Notemaker";
export const SUPPORT = () => process.env.SUPPORT_EMAIL || process.env.SMTP_USER || "support@autobot360.com";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-14">
        <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Last updated {updated}</p>
        {!process.env.COMPANY_NAME && (
          <div className="mt-6 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 dark:text-amber-200">Template provided with the software. Have a lawyer review and complete it for your company, jurisdiction and processors before relying on it. Set <code>COMPANY_NAME</code> and <code>SUPPORT_EMAIL</code> to fill in the placeholders.</div>
        )}
        <div className="mt-8 space-y-4 text-sm leading-relaxed text-muted-foreground [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_b]:text-foreground">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
