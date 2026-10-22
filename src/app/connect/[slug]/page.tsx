import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { FaqList } from "@/components/seo/faq-list";
import { CONNECT_PAGES, connectBySlug } from "@/lib/content/connect";
import { breadcrumbLd, faqLd, howToLd, pageMeta } from "@/lib/seo";
import { ctaClass } from "@/components/ui/button";
import { IntegrationIcon } from "@/components/integration-icons";
import { BRAND } from "@/lib/brand";

export const generateStaticParams = () => CONNECT_PAGES.map((p) => ({ slug: p.slug }));
export function generateMetadata({ params }: { params: { slug: string } }) {
  const p = connectBySlug(params.slug);
  return p ? pageMeta({ title: p.title, description: p.description, path: `/connect/${p.slug}` }) : {};
}

export default function ConnectPage({ params }: { params: { slug: string } }) {
  const p = connectBySlug(params.slug);
  if (!p) notFound();
  const path = `/connect/${p.slug}`;
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[howToLd(`Connect ${p.name} to ${BRAND.name}`, p.description, p.steps), faqLd(p.faqs), breadcrumbLd([["Home", "/"], ["Integrations", "/connect"], [p.name, path]])]} />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <nav aria-label="Breadcrumb" className="eyebrow mb-6"><Link href="/connect" className="hover:text-foreground">Integrations</Link></nav>
        <IntegrationIcon provider={p.slug} size={56} className="mb-5" />
        <h1 className="font-display text-4xl sm:text-5xl">{p.h1}</h1>
        <p className="mt-5 text-lg leading-relaxed text-foreground/90">{p.description}</p>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">What syncs</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{p.what.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <section className="mt-10"><h2 className="font-display text-2xl sm:text-3xl">How to set it up</h2><ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">{p.steps.map((t) => <li key={t}>{t}</li>)}</ol></section>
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
