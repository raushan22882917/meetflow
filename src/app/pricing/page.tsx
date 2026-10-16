import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd, faqLd, pageMeta, softwareLd } from "@/lib/seo";
import { PricingTable } from "./pricing-table";

export const metadata = pageMeta({ title: "Pricing: free plan, Pro $12 and Business $25 per user", description: `Promisely pricing: Free (5 meetings a month, 1 integration), Pro $12 per user per month (₹799) with unlimited meetings and all integrations, Business $25 (₹1,999) with analytics, audit log and retention policies.`, path: "/pricing" });

const faqs = [
  ["Is there a free trial?", "The Free plan is permanent: 5 meetings a month and one integration. Upgrade when you outgrow it."],
  ["How is per-user pricing counted?", "Every member of your workspace is a seat. Viewers count too, so invite only who needs access."],
  ["Can I pay in rupees?", "Yes. Pick INR to pay via Razorpay (UPI, cards, netbanking); USD is billed by Stripe."],
  ["What happens if I downgrade?", "You keep your data. Features above the Free limits pause until you upgrade again."],
];

export default function Pricing() {
  return (
    <div>
      <SiteHeader />
      <JsonLd data={[softwareLd(), faqLd(faqs.map(([q, a]) => ({ q, a }))), breadcrumbLd([["Home", "/"], ["Pricing", "/pricing"]])]} />
      <main className="mx-auto max-w-6xl px-4 py-16">
        <p className="eyebrow text-center">Pricing</p>
        <h1 className="font-display mt-3 text-center text-5xl sm:text-6xl">Pricing that scales with your team</h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">Start free. Pay per user when you need unlimited meetings and every integration. USD via Stripe, INR via Razorpay.</p>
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
