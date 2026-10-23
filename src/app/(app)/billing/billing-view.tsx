"use client";
import { useState } from "react";
import { Check, CreditCard, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PLAN_CARDS, defaultCurrency, money, type Currency } from "@/components/plan-cards";
import { cn } from "@/lib/utils";

type Usage = { minutes: number; minutesLimit: number; questions: number; questionsLimit: number; seats: number; seatsLimit: number };

function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number; unit?: string }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="min-w-[10rem] flex-1">
      <div className="flex justify-between text-xs"><span className="text-muted-foreground">{label}</span><span>{unit === "h" ? `${(used / 60).toFixed(1)} / ${limit / 60} h` : `${used} / ${limit}`}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><div className={cn("h-full rounded-full", pct >= 100 ? "bg-red-400" : pct >= 80 ? "bg-amber-400" : "brand-gradient")} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function BillingView({ plan, usage, provider, periodEnd, isAdmin, configured }: { plan: string; usage: Usage; provider: string | null; periodEnd: string | null; isAdmin: boolean; configured: { stripe: boolean; razorpay: boolean; razorpayAnnual?: boolean; paypal?: boolean } }) {
  const [yearly, setYearly] = useState(false);
  const [cur, setCur] = useState<Currency>(() => { try { return defaultCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return "INR"; } });
  const [err, setErr] = useState("");
  const go = async (url: string, body?: object) => {
    setErr("");
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error ?? "Something went wrong. Try again.");
    location.href = j.url;
  };
  const name = PLAN_CARDS.find((p) => p.key.toUpperCase() === plan)?.name ?? plan;
  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="brand-gradient h-1 w-full" />
        <CardBody className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><CreditCard className="h-5 w-5" /></div>
            <div className="flex-1">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Current plan</div>
              <div className="text-2xl font-bold tracking-tight">{name} {periodEnd && <span className="text-sm font-normal text-muted-foreground">· renews {periodEnd}</span>}</div>
            </div>
            {provider === "stripe" && isAdmin && <Button variant="outline" onClick={() => go("/api/billing/portal")}>Manage subscription</Button>}
          </div>
          <div className="flex flex-wrap gap-4">
            <Meter label="Recording hours" used={usage.minutes} limit={usage.minutesLimit} unit="h" />
            <Meter label="AI questions" used={usage.questions} limit={usage.questionsLimit} />
            <Meter label="Users" used={usage.seats} limit={usage.seatsLimit} />
          </div>
        </CardBody>
      </Card>
      <div className="flex items-center justify-between">
        <div className="flex rounded-lg border border-border bg-muted/30 p-1 text-sm" role="group" aria-label="Billing period">
          {([false, true] as const).map((y) => <button key={String(y)} aria-pressed={yearly === y} onClick={() => setYearly(y)} className={cn("rounded-md px-3 py-1.5 transition-colors", yearly === y ? "brand-gradient text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{y ? "Yearly (2 months free)" : "Monthly"}</button>)}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex rounded-lg border border-border bg-muted/30 p-1 text-sm" role="group" aria-label="Currency">
            {(["INR", "USD"] as const).map((c) => <button key={c} aria-pressed={cur === c} onClick={() => setCur(c)} className={cn("rounded-md px-3 py-1.5 transition-colors", cur === c ? "brand-gradient text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{c === "INR" ? "₹ INR" : "$ USD"}</button>)}
          </div>
          <span className="hidden text-xs text-muted-foreground sm:inline">{cur === "INR" ? "Includes 18% GST. Razorpay." : "US dollars. PayPal."}</span>
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      <div className="grid gap-5 md:grid-cols-3">
        {PLAN_CARDS.map((p) => {
          const key = p.key.toUpperCase();
          const price = cur === "INR" ? (yearly ? p.inrYear : p.inr) : yearly ? p.usdYear : p.usd;
          const ok = cur === "USD" ? !!configured.paypal : yearly ? !!configured.razorpayAnnual : configured.razorpay;
          const isCurrent = key === plan;
          const popular = p.popular && !isCurrent;
          return (
            <Card key={p.key} className={cn("relative flex flex-col transition-transform", isCurrent ? "border-brand/50" : popular ? "glow-brand md:-translate-y-1.5" : "hover:-translate-y-0.5 hover:shadow-md")}>
              {popular && <div className="absolute -top-3 left-1/2 -translate-x-1/2"><Badge className="brand-gradient border-transparent px-2.5 py-1 text-white shadow-soft"><Sparkles className="mr-1 h-3 w-3" /> Most popular</Badge></div>}
              <CardBody className="flex flex-1 flex-col space-y-4 pt-6">
                <div>
                  <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">{p.name}</h3>{isCurrent && <Badge tone="brand">current</Badge>}</div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{p.blurb}</p>
                </div>
                <div className="text-3xl font-bold tracking-tight">{money(cur, price)}<span className="text-sm font-normal text-muted-foreground">{price === 0 ? "" : yearly ? " /year" : " /month"}</span></div>
                <ul className="flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /><span className="text-muted-foreground">{f}</span></li>)}</ul>
                {key !== "FREE" && key !== plan && isAdmin && (
                  <Button variant={popular ? "brand" : "outline"} className="w-full" disabled={!ok} onClick={() => go("/api/billing/checkout", { plan: key, provider: cur === "USD" ? "paypal" : "razorpay", interval: yearly ? "year" : "month" })}>
                    {ok ? `Upgrade to ${p.name}` : "Payments are being set up"}
                  </Button>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
