import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { FaqList } from "@/components/seo/faq-list";
import { CONNECT_PAGES, TASK_RULES, connectBySlug, isTaskTool } from "@/lib/content/connect";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { ctaClass } from "@/components/ui/button";
import { IntegrationIcon } from "@/components/integration-icons";
import { BRAND } from "@/lib/brand";

export const generateStaticParams = () => CONNECT_PAGES.map((p) => ({ slug: p.slug }));
export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const p = connectBySlug(params.slug);
  return p ? pageMeta({ title: p.title, description: p.description, path: `/connect/${p.slug}`, eyebrow: `${p.name} integration` }) : {};
}

export default async function ConnectPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const p = connectBySlug(params.slug);
  if (!p) notFound();
  const path = `/connect/${p.slug}`;
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[faqLd(p.faqs), breadcrumbLd([["Home", "/"], ["Integrations", "/connect"], [p.name, path]])]} />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <nav aria-label="Breadcrumb" className="eyebrow mb-6"><Link href="/connect" className="hover:text-foreground">Integrations</Link></nav>
        <IntegrationIcon provider={p.slug} size={56} className="mb-5" />
        <h1 className="font-display text-4xl sm:text-5xl">{p.h1}</h1>
        <p className="mt-5 text-lg leading-relaxed text-foreground/90">{p.description}</p>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">What it does</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{p.what.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">Before you start</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{p.before.map((t) => <li key={t}>{t}</li>)}</ul></section>
        {p.fields && (
          <section className="mt-10">
            <h2 className="font-display text-2xl sm:text-3xl">What gets sent to {p.name}</h2>
            <div className="mt-4 overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-card/60 text-xs text-muted-foreground"><tr><th scope="col" className="px-4 py-2.5 font-medium">In {BRAND.name}</th><th scope="col" className="px-4 py-2.5 font-medium">In {p.name}</th></tr></thead>
                <tbody>{p.fields.map(([a, b]) => <tr key={a} className="border-t border-border"><td className="px-4 py-2.5 font-medium">{a}</td><td className="px-4 py-2.5 text-muted-foreground">{b}</td></tr>)}</tbody>
              </table>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{TASK_RULES.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        )}
        {p.messages && <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">What people receive</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{p.messages.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">{isTaskTool(p) ? `What comes back from ${p.name}` : "How updates flow"}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{p.syncBack.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">How to set it up</h2><ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">{p.steps.map((t) => <li key={t}>{t}</li>)}</ol></section>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">Good to know</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{p.limits.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">Other integrations</h2><ul className="mt-4 flex flex-wrap gap-2 text-sm">{CONNECT_PAGES.filter((o) => o.slug !== p.slug).map((o) => <li key={o.slug}><Link href={`/connect/${o.slug}`} className="flex items-center gap-2 rounded-full border border-border bg-card/50 py-1 pl-1 pr-3 hover:border-foreground/20"><IntegrationIcon provider={o.slug} size={22} className="rounded-full" />{o.name}</Link></li>)}</ul></section>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">Questions</h2><div className="mt-4"><FaqList items={p.faqs} /></div></section>
        <aside className="mt-14 rounded-2xl border border-border bg-card/50 p-8 text-center">
          <h2 className="font-display text-2xl">Connect {p.name} in minutes</h2>
          <div className="mt-5 flex flex-wrap justify-center gap-3"><Link href="/signup" className={ctaClass("primary", "lg")}>Start free</Link><Link href="/docs#connect" className={ctaClass("outline", "lg")}>Full setup docs</Link></div>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
