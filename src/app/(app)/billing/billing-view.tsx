"use client";
import { useState } from "react";
import { BarChart3, Check, Clock, CreditCard, MessageSquare, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { COMPARE, PLAN_CARDS, defaultCurrency, money, type Currency } from "@/components/plan-cards";
import { PLANS, type PlanKey } from "@/lib/plans";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type Usage = { minutes: number; minutesLimit: number; questions: number; questionsLimit: number; seats: number; seatsLimit: number };

/** One usage number: a big value, a thin bar that warms up near the limit, and what is left. Seats are a cap, not a warning, so they stay calm. */
function Meter({ icon: Icon, label, value, of, pct, left, calm }: { icon: typeof Clock; label: string; value: string; of: string; pct: number; left: string; calm?: boolean }) {
  const tone = calm ? "bg-foreground/60" : pct >= 100 ? "bg-red-400" : pct >= 80 ? "bg-amber-400" : "brand-gradient";
  return (
    <div className="rounded-xl border border-border bg-background/40 p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</div>
      <div className="mt-2 flex items-baseline gap-1.5"><span className="font-display text-3xl tracking-tight">{value}</span><span className="text-sm text-muted-foreground">of {of}</span></div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }} /></div>
      <div className="mt-2 text-xs text-muted-foreground">{left}</div>
    </div>
  );
}

const STAT_ICON = [Users, Clock, MessageSquare] as const;

export function BillingView({ plan, usage, provider, periodEnd, isAdmin, configured }: { plan: string; usage: Usage; provider: string | null; periodEnd: string | null; isAdmin: boolean; configured: { stripe: boolean; razorpay: boolean; razorpayAnnual?: boolean; paypal?: boolean } }) {
  const [yearly, setYearly] = useState(false);
  const [cur, setCur] = useState<Currency>(() => { try { return defaultCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return "INR"; } });
  const [busy, setBusy] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);

  const go = async (url: string, body?: object, key?: string) => {
    setBusy(key ?? url);
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return toast(j.error ?? "Something went wrong. Try again.", "error");
    location.href = j.url;
  };

  const current = PLAN_CARDS.find((p) => p.key.toUpperCase() === plan);
  const minPct = Math.min(100, Math.round((usage.minutes / usage.minutesLimit) * 100));
  const qPct = Math.min(100, Math.round((usage.questions / usage.questionsLimit) * 100));
  const leftMin = Math.max(0, usage.minutesLimit - usage.minutes);
  const fmtLeft = (m: number) => (m >= 60 ? `${(m / 60).toFixed(1)} hours left this month` : `${m} minutes left this month`);

  return (
    <div className="space-y-8">
      {/* Overview */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card/50">
        <div className="brand-gradient h-1" />
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><CreditCard className="h-5 w-5" aria-hidden /></div>
              <div>
                <div className="eyebrow">Current plan</div>
                <div className="mt-0.5 flex items-center gap-2"><span className="font-display text-3xl tracking-tight">{current?.name ?? plan}</span>{plan !== "FREE" && <Badge tone="green">Active</Badge>}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{periodEnd ? `${provider === "paypal" ? "Paid until" : "Renews on"} ${periodEnd}` : plan === "FREE" ? "Free forever. Upgrade any time." : "Billed through " + (provider ?? "your payment provider")}</div>
              </div>
            </div>
            {provider === "stripe" && isAdmin && <Button variant="outline" onClick={() => go("/api/billing/portal", undefined, "portal")}>Manage subscription</Button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Meter icon={Clock} label="Recording this month" value={(usage.minutes / 60).toFixed(1)} of={`${usage.minutesLimit / 60} hours`} pct={minPct} left={leftMin > 0 ? fmtLeft(leftMin) : "Used up. The bot resumes on the 1st, or upgrade."} />
            <Meter icon={MessageSquare} label="AI questions" value={String(usage.questions)} of={String(usage.questionsLimit)} pct={qPct} left={usage.questionsLimit - usage.questions > 0 ? `${usage.questionsLimit - usage.questions} left this month` : "Used up. They reset on the 1st."} />
            <Meter icon={Users} label="Users" value={String(usage.seats)} of={String(usage.seatsLimit)} pct={Math.min(100, Math.round((usage.seats / usage.seatsLimit) * 100))} calm left={usage.seats > usage.seatsLimit ? "More users than this plan includes. Upgrade or remove some." : usage.seats === usage.seatsLimit ? (plan === "BUSINESS" ? "All seats in use" : "Upgrade to add teammates") : `${usage.seatsLimit - usage.seats} seat${usage.seatsLimit - usage.seats === 1 ? "" : "s"} free`} />
          </div>
        </div>
      </section>

      {/* Plans */}
      <section aria-labelledby="plans-h">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="plans-h" className="font-display text-2xl">Choose a plan</h2>
            <p className="mt-1 text-sm text-muted-foreground">{cur === "INR" ? "Rupees, GST included. Pay by UPI, card or netbanking with Razorpay." : "US dollars, paid with PayPal. One payment covers the period you choose and does not renew by itself. We remind you before it ends."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-border bg-muted/30 p-1 text-sm" role="group" aria-label="Billing period">
              {([false, true] as const).map((y) => <button key={String(y)} aria-pressed={yearly === y} onClick={() => setYearly(y)} className={cn("rounded-md px-3 py-1.5 transition-colors", yearly === y ? "brand-gradient text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{y ? <>Yearly <span className="ml-1 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">2 months free</span></> : "Monthly"}</button>)}
            </div>
            <div className="flex rounded-lg border border-border bg-muted/30 p-1 text-sm" role="group" aria-label="Currency">
              {(["INR", "USD"] as const).map((c) => <button key={c} aria-pressed={cur === c} onClick={() => setCur(c)} className={cn("rounded-md px-3 py-1.5 transition-colors", cur === c ? "brand-gradient text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{c === "INR" ? "₹ INR" : "$ USD"}</button>)}
            </div>
          </div>
        </div>

        <div className="grid items-stretch gap-5 md:grid-cols-3">
          {PLAN_CARDS.map((p) => {
            const key = p.key.toUpperCase();
            const price = cur === "INR" ? (yearly ? p.inrYear : p.inr) : yearly ? p.usdYear : p.usd;
            const perMonth = yearly && price ? Math.round((cur === "INR" ? p.inrYear : p.usdYear) / 12) : 0;
            const ok = cur === "USD" ? !!configured.paypal : yearly ? !!configured.razorpayAnnual : configured.razorpay;
            const isCurrent = key === plan;
            const popular = p.popular && !isCurrent;
            const lim = PLANS[key as PlanKey];
            const shared = lim.seats > 1 ? ", shared" : "";
            const stats = [`${lim.seats} user${lim.seats === 1 ? "" : "s"}`, `${lim.recordingMinutes / 60} hour${lim.recordingMinutes === 60 ? "" : "s"} recording a month${shared}`, `${lim.aiQuestions} AI questions a month${shared}`];
            // The three headline numbers are shown above; the list below keeps everything else.
            const rest = p.features.filter((f) => !/^\d+ users?$/.test(f) && !/^\d+ hours? of recording/.test(f) && !/^\d+ AI questions/.test(f));
            return (
              <div key={p.key} className={cn("relative rounded-2xl p-px", popular ? "bg-gradient-to-b from-brand/70 via-brand/20 to-transparent shadow-[0_0_40px_-12px_hsl(var(--brand)/0.5)]" : isCurrent ? "bg-brand/40" : "bg-border")}>
                {popular && <span className="brand-gradient absolute -top-3 left-6 z-10 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-brand-foreground shadow-soft"><Sparkles className="h-3 w-3" aria-hidden />Most popular</span>}
                {isCurrent && <span className="absolute -top-3 left-6 z-10 rounded-full border border-brand/40 bg-card px-2.5 py-1 text-[11px] font-medium text-brand">Your plan</span>}
                <div className="flex h-full flex-col rounded-[15px] bg-card p-6">
                  <h3 className="font-display text-2xl">{p.name}</h3>
                  <p className="mt-1 min-h-[2.5rem] text-sm text-muted-foreground">{p.blurb}</p>
                  <div className="mt-4">
                    <div className="flex items-baseline gap-1.5"><span className="font-display text-5xl tracking-tight">{money(cur, price)}</span><span className="text-sm text-muted-foreground">{price === 0 ? "forever" : yearly ? "/ year" : "/ month"}</span></div>
                    <div className="mt-1 h-4 text-xs text-muted-foreground">{perMonth ? `${money(cur, perMonth)} a month, billed yearly` : ""}</div>
                  </div>
                  <ul className="mt-5 grid grid-cols-1 gap-2 rounded-xl border border-border bg-background/40 p-3 text-sm">
                    {stats.map((t, i) => { const I = STAT_ICON[i]; return <li key={t} className="flex items-center gap-2.5"><I className="h-4 w-4 shrink-0 text-brand" aria-hidden />{t}</li>; })}
                  </ul>
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                    {rest.map((f) => <li key={f} className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden /><span className="text-muted-foreground">{f}</span></li>)}
                  </ul>
                  <div className="mt-6">
                    {isCurrent && provider === "paypal" && key !== "FREE" && isAdmin ? <Button variant="outline" className="w-full" disabled={!ok || busy === key} onClick={() => go("/api/billing/checkout", { plan: key, provider: "paypal", interval: yearly ? "year" : "month" }, key)}>{busy === key ? "Opening checkout…" : `Extend by ${yearly ? "1 year" : "1 month"}`}</Button>
                      : isCurrent ? <Button variant="outline" className="w-full" disabled>Current plan</Button>
                      : key === "FREE" ? <Button variant="ghost" className="w-full" disabled>Included</Button>
                      : isAdmin ? <Button variant={popular ? "brand" : "outline"} className="w-full" disabled={!ok || busy === key} onClick={() => go("/api/billing/checkout", { plan: key, provider: cur === "USD" ? "paypal" : "razorpay", interval: yearly ? "year" : "month" }, key)}>{busy === key ? "Opening checkout…" : ok ? `Upgrade to ${p.name}` : "Payments are being set up"}</Button>
                      : <p className="text-center text-xs text-muted-foreground">Ask a workspace admin to upgrade.</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Compare */}
      <section>
        <button onClick={() => setShowCompare((v) => !v)} aria-expanded={showCompare} className="flex items-center gap-2 text-sm font-medium hover:text-brand"><BarChart3 className="h-4 w-4" aria-hidden />{showCompare ? "Hide" : "Compare"} all plan features</button>
        {showCompare && (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card/50">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left"><tr><th className="p-3 font-medium">Feature</th>{PLAN_CARDS.map((p) => <th key={p.key} className={cn("p-3 font-medium", p.key.toUpperCase() === plan && "text-brand")}>{p.name}</th>)}</tr></thead>
              <tbody className="divide-y divide-border">{COMPARE.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={cn("p-3", i === 0 ? "font-medium" : "text-muted-foreground")}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-center text-xs text-muted-foreground">Limits reset on the 1st of every month. Your meetings and notes are never deleted when a plan changes.</p>
    </div>
  );
}
