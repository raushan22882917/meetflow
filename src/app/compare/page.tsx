import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { CHECKED, COMPARISONS } from "@/lib/content/compare";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { BRAND } from "@/lib/brand";

export const metadata = pageMeta({ title: `${BRAND.name} compared: Otter.ai, Fireflies.ai and Fathom alternatives`, description: `How ${BRAND.name} compares with Otter.ai, Fireflies.ai and Fathom on Hinglish, action items, task sync, reminders and pricing. Facts from each vendor's site.`, path: "/compare", eyebrow: "Comparisons" });

export default function CompareIndex() {
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[breadcrumbLd([["Home", "/"], ["Compare", "/compare"]])]} />
      <main className="mx-auto max-w-4xl px-6 py-16">
        <p className="eyebrow">Compare</p>
        <h1 className="font-display mt-3 text-4xl sm:text-5xl">{BRAND.name} compared with other AI notetakers</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">Honest, side-by-side comparisons on what matters after the meeting: action items with owners, task sync, reminders, Hindi and Hinglish, and price. Competitor facts come from their own websites, checked {CHECKED}.</p>
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {COMPARISONS.map((c) => (
            <li key={c.slug}><Link href={`/compare/${c.slug}`} className="card-lift group flex h-full flex-col rounded-2xl border border-border bg-card/50 p-5 hover:bg-card"><span className="font-medium">{c.h1}</span><span className="mt-2 flex-1 text-sm text-muted-foreground">{c.tldr.split(". ")[0]}.</span><span className="mt-4 inline-flex items-center gap-1 text-sm text-foreground/80 group-hover:text-foreground">Read comparison <ArrowRight className="h-3.5 w-3.5" /></span></Link></li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
