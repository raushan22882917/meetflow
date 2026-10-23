import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd, faqLd, pageMeta, softwareLd } from "@/lib/seo";
import { PricingTable } from "./pricing-table";

export const metadata = pageMeta({ title: "Pricing: free plan, Pro ₹999 and Team Pro ₹2,999 a month", description: `Notemaker pricing in rupees, GST included: Free (1 hour of recording a month), Pro ₹999 a month for one person (8 hours, 100 AI questions) and Team Pro ₹2,999 a month for 5 users (25 shared hours, 500 AI questions). Save two months with yearly billing.`, path: "/pricing" });

const faqs = [
  ["Is there a free trial?", "The Free plan is permanent: 1 hour of recording and 5 AI questions a month. Upgrade when you outgrow it."],
  ["Do prices include GST?", "Yes. ₹999 and ₹2,999 a month include 18% GST. Yearly plans are ₹9,990 and ₹29,990, which is two months free."],
  ["What counts as recording hours?", "The length of meetings the bot records or audio you upload and transcribe. Pasting a transcript does not use recording hours. Hours reset on the 1st of each month."],
  ["How do the 5 Team Pro users share limits?", "Recording hours and AI questions are shared by everyone in the workspace. Each user needs a seat, up to 5."],
  ["What happens if I downgrade or run out of hours?", "You keep your data. The bot stops joining when the month's hours are used up and starts again on the 1st, or when you upgrade."],
];

export default function Pricing() {
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[softwareLd(), faqLd(faqs.map(([q, a]) => ({ q, a }))), breadcrumbLd([["Home", "/"], ["Pricing", "/pricing"]])]} />
      <main className="mx-auto max-w-6xl px-4 py-16">
        <p className="eyebrow text-center">Pricing</p>
        <h1 className="font-display mt-3 text-center text-5xl sm:text-6xl">Simple pricing in rupees</h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">Start free. Upgrade for more recording hours, AI questions and integrations. Prices are in rupees and include GST, paid with UPI, cards or netbanking via Razorpay.</p>
        <PricingTable />
        <section className="mx-auto mt-20 max-w-3xl">
          <h2 className="font-display mb-6 text-3xl">Frequently asked</h2>
          <div className="space-y-3">{faqs.map(([q, a]) => <details key={q} className="rounded-xl border border-border bg-card/50 p-4"><summary className="cursor-pointer font-medium">{q}</summary><p className="mt-2 text-sm text-muted-foreground">{a}</p></details>)}</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
