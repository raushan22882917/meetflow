import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { FaqList } from "@/components/seo/faq-list";
import { GUIDES, guideBySlug, readingMinutes } from "@/lib/content/guides";
import { articleLd, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { ctaClass } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));
export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const g = guideBySlug(params.slug);
  return g ? pageMeta({ title: g.title, description: g.description, path: `/guides/${g.slug}`, type: "article", published: g.published, eyebrow: "Guide" }) : {};
}

export default async function GuidePage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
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
          <p className="eyebrow mt-4">By the {BRAND.name} team · {g.updated ? <>Updated <time dateTime={g.updated}>{g.updated}</time></> : <time dateTime={g.published}>{g.published}</time>} · {readingMinutes(g)} min read</p>
          <div className="mt-6 rounded-xl border border-border bg-card/50 p-4"><p className="eyebrow">Short answer</p><p className="mt-1.5 leading-relaxed">{g.tldr}</p></div>
          <p className="mt-6 text-lg leading-relaxed text-foreground/90">{g.intro}</p>
          <nav aria-label="On this page" className="mt-8 rounded-xl border border-border p-4 text-sm">
            <p className="eyebrow">On this page</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">{g.sections.map((s, i) => <li key={s.h}><a href={`#s${i}`} className="hover:text-foreground">{s.h}</a></li>)}</ol>
          </nav>
          {g.sections.map((s, i) => (
            <section key={s.h} id={`s${i}`} className="mt-10 scroll-mt-24">
              <h2 className="font-display text-2xl sm:text-3xl">{s.h}</h2>
              {s.p?.map((t) => <p key={t} className="mt-3 leading-relaxed text-muted-foreground">{t}</p>)}
              {s.list && (s.ordered
                ? <ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">{s.list.map((t) => <li key={t}>{t}</li>)}</ol>
                : <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{s.list.map((t) => <li key={t}>{t}</li>)}</ul>)}
              {s.table && (
                <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-card/60 text-xs text-muted-foreground"><tr>{s.table.head.map((h) => <th key={h} scope="col" className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
                    <tbody>{s.table.rows.map((r) => <tr key={r.join("|")} className="border-t border-border">{r.map((c, j) => <td key={j} className={`px-4 py-2.5 align-top ${j === 0 ? "font-medium" : "text-muted-foreground"}`}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
          <section className="mt-12"><h2 className="font-display text-2xl sm:text-3xl">Frequently asked questions</h2><div className="mt-4"><FaqList items={g.faqs} /></div></section>
        </article>
        <section className="mt-14" aria-labelledby="related-h">
          <h2 id="related-h" className="font-display text-2xl">Related guides</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">
            {g.related.map(guideBySlug).filter((r): r is NonNullable<typeof r> => !!r).map((r) => (
              <li key={r.slug}><Link href={`/guides/${r.slug}`} className="card-lift block h-full rounded-xl border border-border bg-card/50 p-4 text-sm hover:bg-card"><span className="font-medium">{r.h1}</span><span className="mt-1 block text-xs text-muted-foreground">{readingMinutes(r)} min read</span></Link></li>
            ))}
          </ul>
        </section>
        <aside className="mt-14 rounded-2xl border border-border bg-card/50 p-8 text-center">
          <h2 className="font-display text-2xl">Let {BRAND.name} do this for you</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Action items, owners, deadlines and reminders, straight from your meetings. Free for 1 hour of recording a month.</p>
          <Link href="/signup" className={`${ctaClass("primary", "lg")} mt-5`}>Start free</Link>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
