import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { FaqList } from "@/components/seo/faq-list";
import { GUIDES, guideBySlug } from "@/lib/content/guides";
import { articleLd, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { ctaClass } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));
export function generateMetadata({ params }: { params: { slug: string } }) {
  const g = guideBySlug(params.slug);
  return g ? pageMeta({ title: g.title, description: g.description, path: `/guides/${g.slug}`, type: "article", published: g.published }) : {};
}

export default function GuidePage({ params }: { params: { slug: string } }) {
  const g = guideBySlug(params.slug);
  if (!g) notFound();
  const path = `/guides/${g.slug}`;
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[articleLd({ title: g.title, description: g.description, path, published: g.published, updated: g.updated }), faqLd(g.faqs), breadcrumbLd([["Home", "/"], ["Guides", "/guides"], [g.h1, path]])]} />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <nav aria-label="Breadcrumb" className="eyebrow mb-6"><Link href="/guides" className="hover:text-foreground">Guides</Link></nav>
        <article>
          <h1 className="font-display text-4xl sm:text-5xl">{g.h1}</h1>
          <p className="eyebrow mt-4"><time dateTime={g.published}>{g.published}</time> · {g.minutes} min read</p>
          <p className="mt-6 text-lg leading-relaxed text-foreground/90">{g.intro}</p>
          {g.sections.map((s) => (
            <section key={s.h} className="mt-10">
              <h2 className="font-display text-2xl sm:text-3xl">{s.h}</h2>
              {s.p?.map((t) => <p key={t} className="mt-3 leading-relaxed text-muted-foreground">{t}</p>)}
              {s.list && <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
            </section>
          ))}
          <section className="mt-12"><h2 className="font-display text-2xl sm:text-3xl">Frequently asked questions</h2><div className="mt-4"><FaqList items={g.faqs} /></div></section>
        </article>
        <aside className="mt-14 rounded-2xl border border-border bg-card/50 p-8 text-center">
          <h2 className="font-display text-2xl">Let {BRAND.name} do this for you</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Action items, owners, deadlines and reminders, straight from your meetings. Free for 5 meetings a month.</p>
          <Link href="/signup" className={`${ctaClass("primary", "lg")} mt-5`}>Start free</Link>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
