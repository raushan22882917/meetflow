import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { GUIDES, readingMinutes } from "@/lib/content/guides";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { BRAND } from "@/lib/brand";

export const metadata = pageMeta({ title: "Guides: meeting action items, follow-up and decision logs", description: `Practical guides on turning meetings into action items, writing follow-ups, keeping a decision log, recording consent and Hinglish meeting notes. From ${BRAND.name}.`, path: "/guides" });

export default function Guides() {
  return (
    <div>
      <SiteHeader />
      <JsonLd data={breadcrumbLd([["Home", "/"], ["Guides", "/guides"]])} />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="eyebrow">Guides</p>
        <h1 className="font-display mt-3 text-4xl sm:text-5xl">Make meetings produce results</h1>
        <p className="mt-4 text-muted-foreground">Short, practical answers on action items, follow-up, decision logs and recording consent.</p>
        <ul className="mt-10 space-y-4">
          {GUIDES.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="block rounded-2xl border border-border bg-card/50 p-6 transition-colors hover:bg-card">
                <h2 className="font-display text-2xl">{g.h1}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{g.description}</p>
                <p className="eyebrow mt-4">{readingMinutes(g)} min read</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
