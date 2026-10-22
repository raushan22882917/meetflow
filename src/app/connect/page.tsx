import { IntegrationIcon } from "@/components/integration-icons";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { CONNECT_PAGES } from "@/lib/content/connect";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { BRAND } from "@/lib/brand";
import { chatList, chatNames, pmList, pmNames } from "@/lib/integrations/enabled";

export const metadata = pageMeta({ title: `Integrations: ${pmNames().slice(0, 4).join(", ")}, ${chatNames().slice(0, 3).join(", ")} and more`, description: `${BRAND.name} syncs meeting action items to ${pmList()}, and follows up on ${chatList()} and email.`, path: "/connect" });

export default function Connect() {
  const groups: [string, (p: (typeof CONNECT_PAGES)[number]) => boolean][] = [["Task tools", (p) => p.kind.startsWith("Project")], ["Messaging", (p) => p.kind.startsWith("Chat")], ["Calendars", (p) => p.kind === "Calendar"]];
  return (
    <div>
      <SiteHeader />
      <JsonLd data={breadcrumbLd([["Home", "/"], ["Integrations", "/connect"]])} />
      <main className="mx-auto max-w-4xl px-6 py-16">
        <p className="eyebrow">Integrations</p>
        <h1 className="font-display mt-3 text-4xl sm:text-5xl">Works where your team already works</h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">Tasks go to the tool you use, and reminders go to the chat you read. Anything else connects through the REST API, webhooks, MCP, or Zapier, Make and n8n.</p>
        {groups.map(([label, f]) => (
          <section key={label} className="mt-12">
            <h2 className="font-display text-2xl">{label}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {CONNECT_PAGES.filter(f).map((p) => (
                <Link key={p.slug} href={`/connect/${p.slug}`} className="rounded-2xl border border-border bg-card/50 p-5 transition-colors hover:bg-card">
                  <div className="flex items-center gap-3"><IntegrationIcon provider={p.slug} size={36} /><h3 className="font-medium">{p.name}</h3></div>
                  <p className="mt-2 text-sm text-muted-foreground">{p.what[0]}</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
