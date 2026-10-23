import { db } from "@/lib/db";
import { workerOnline, botProvider } from "@/lib/bot";
import { aiProvider } from "@/lib/ai/extract";
import { emailTransport } from "@/lib/comms/email";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMeta({ title: "Status", description: "Live status of the Notemaker app, meeting bot, AI and email.", path: "/status" });

async function check<T>(f: () => Promise<T>): Promise<boolean> {
  try { await f(); return true; } catch { return false; }
}

export default async function Status() {
  const t0 = Date.now();
  const dbOk = await check(() => db.$queryRaw`select 1`);
  const rows: [string, "up" | "down" | "off", string][] = [
    ["Web app", "up", "Serving this page"],
    ["Database", dbOk ? "up" : "down", dbOk ? `Responding in ${Date.now() - t0} ms` : "Not responding"],
    ["Meeting bot", botProvider() ? (botProvider() === "self" ? (workerOnline() ? "up" : "down") : "up") : "off", botProvider() ? (botProvider() === "self" && !workerOnline() ? "Worker has not checked in during the last minute" : "Ready to join meetings") : "Not configured"],
    ["AI extraction", aiProvider() ? "up" : "off", aiProvider() ? "Model configured" : "Using the basic fallback"],
    ["Email", emailTransport() !== null ? "up" : "off", emailTransport() !== null ? "Configured" : "Not configured"],
  ];
  const bad = rows.some((r) => r[1] === "down");
  return (
    <div className="bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-6 py-16">
        <p className="eyebrow">Status</p>
        <h1 className="font-display mt-3 text-4xl">{bad ? "Some systems need attention" : "All systems working"}</h1>
        <ul className="mt-8 divide-y divide-border rounded-2xl border border-border bg-card/50">
          {rows.map(([name, state, note]) => (
            <li key={name} className="flex items-center justify-between gap-4 p-4 text-sm">
              <div><div className="font-medium">{name}</div><div className="text-xs text-muted-foreground">{note}</div></div>
              <span className={`flex items-center gap-2 text-xs ${state === "up" ? "text-emerald-400" : state === "down" ? "text-red-400" : "text-muted-foreground"}`}>
                <span className={`h-2 w-2 rounded-full ${state === "up" ? "bg-emerald-400" : state === "down" ? "bg-red-400" : "bg-muted-foreground/50"}`} />{state === "up" ? "Operational" : state === "down" ? "Down" : "Not set up"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">Checked {new Date().toUTCString()}. This page reflects the app server only.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
