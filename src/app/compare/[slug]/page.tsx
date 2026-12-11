import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { FaqList } from "@/components/seo/faq-list";
import { CHECKED, COMPARISONS, compareBySlug } from "@/lib/content/compare";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { ctaClass } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const generateStaticParams = () => COMPARISONS.map((c) => ({ slug: c.slug }));
export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const c = compareBySlug(params.slug);
  return c ? pageMeta({ title: c.title, description: c.description, path: `/compare/${c.slug}`, eyebrow: "Comparison" }) : {};
}

export default async function ComparePage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const c = compareBySlug(params.slug);
  if (!c) notFound();
  const path = `/compare/${c.slug}`;
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[faqLd(c.faqs), breadcrumbLd([["Home", "/"], ["Compare", "/compare"], [c.h1, path]])]} />
      <main className="mx-auto max-w-4xl px-6 py-16">
        <nav aria-label="Breadcrumb" className="eyebrow mb-6"><Link href="/compare" className="hover:text-foreground">Compare</Link></nav>
        <h1 className="font-display text-4xl sm:text-5xl">{c.h1}</h1>
        <p className="eyebrow mt-4">Facts checked <time dateTime={CHECKED}>{CHECKED}</time> from each company&apos;s own website</p>
        <div className="mt-6 rounded-xl border border-border bg-card/50 p-4"><p className="eyebrow">Short answer</p><p className="mt-1.5 leading-relaxed">{c.tldr}</p></div>
        <p className="mt-6 text-lg leading-relaxed text-foreground/90">{c.intro}</p>

        <section className="mt-10" aria-labelledby="table-h">
          <h2 id="table-h" className="font-display text-2xl sm:text-3xl">Side by side</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-card/60 text-xs text-muted-foreground"><tr><th scope="col" className="w-44 px-4 py-3 font-medium" /><th scope="col" className="px-4 py-3 font-medium text-foreground">{BRAND.name}</th><th scope="col" className="px-4 py-3 font-medium text-foreground">{c.name}</th></tr></thead>
              <tbody>{c.rows.map((r) => <tr key={r.label} className="border-t border-border align-top"><th scope="row" className="px-4 py-3 font-medium">{r.label}</th><td className="px-4 py-3 text-foreground/90">{r.us}</td><td className="px-4 py-3 text-muted-foreground">{r.them}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">“Not documented” means we couldn&apos;t find it on {c.name}&apos;s public pages on {CHECKED}, not that it doesn&apos;t exist. Prices are list prices in US dollars as published and can change.</p>
        </section>

        <section className="mt-12 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card/50 p-6"><h2 className="font-display text-xl">Choose {BRAND.name} if</h2><ul className="mt-4 space-y-2.5 text-sm">{c.chooseUs.map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />{t}</li>)}</ul></div>
          <div className="rounded-2xl border border-border bg-card/50 p-6"><h2 className="font-display text-xl">Choose {c.name} if</h2><ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">{c.chooseThem.map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t}</li>)}</ul></div>
        </section>

        <section className="mt-12"><h2 className="font-display text-2xl sm:text-3xl">Frequently asked questions</h2><div className="mt-4"><FaqList items={c.faqs} /></div></section>

        <section className="mt-12 text-sm" aria-labelledby="src-h">
          <h2 id="src-h" className="font-display text-xl">Sources</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">{c.sources.map(([label, url]) => <li key={url}><a href={url} rel="nofollow noopener" target="_blank" className="underline-offset-4 hover:text-foreground hover:underline">{label}</a></li>)}</ul>
          <p className="mt-3 text-xs text-muted-foreground">{c.name} is a trademark of its owner. This page is our own comparison and isn&apos;t endorsed by {c.name}. Spotted something out of date? Tell us and we&apos;ll fix it.</p>
        </section>

        <section className="mt-12"><h2 className="font-display text-xl">Other comparisons</h2><ul className="mt-3 flex flex-wrap gap-2 text-sm">{COMPARISONS.filter((o) => o.slug !== c.slug).map((o) => <li key={o.slug}><Link href={`/compare/${o.slug}`} className="rounded-full border border-border px-3 py-1.5 hover:border-foreground/20">{o.h1}</Link></li>)}</ul></section>

        <aside className="mt-14 rounded-2xl border border-border bg-card/50 p-8 text-center">
          <h2 className="font-display text-2xl">Try {BRAND.name} on your next meeting</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Free plan with 1 hour of recording a month. No card needed.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3"><Link href="/signup" className={ctaClass("primary", "lg")}>Start free</Link><Link href="/pricing" className={ctaClass("outline", "lg")}>See pricing</Link></div>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
