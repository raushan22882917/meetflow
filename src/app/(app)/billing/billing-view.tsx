"use client";
import { useState } from "react";
import { Check, CreditCard, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PLAN_CARDS } from "@/components/plan-cards";
import { cn } from "@/lib/utils";

export function BillingView({ plan, seats, meetings, provider, periodEnd, isAdmin, configured }: { plan: string; seats: number; meetings: number; provider: string | null; periodEnd: string | null; isAdmin: boolean; configured: { stripe: boolean; razorpay: boolean } }) {
  const [currency, setCurrency] = useState<"USD" | "INR">(typeof Intl !== "undefined" && Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith("Asia/Kolkata") ? "INR" : "USD");
  const [err, setErr] = useState("");
  const go = async (url: string, body?: object) => {
    setErr("");
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json();
    if (!r.ok) return setErr(j.error ?? "Failed");
    location.href = j.url;
  };
  const provider_ = currency === "INR" ? "razorpay" : "stripe";
  const used = plan === "FREE" ? Math.min(100, Math.round((meetings / 5) * 100)) : null;
  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="brand-gradient h-1 w-full" />
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><CreditCard className="h-5 w-5" /></div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Current plan</div>
              <div className="text-2xl font-bold tracking-tight">{plan[0] + plan.slice(1).toLowerCase()} {periodEnd && <span className="text-sm font-normal text-muted-foreground">· renews {periodEnd}</span>}</div>
              <div className="mt-1 text-xs text-muted-foreground">{seats} seat{seats > 1 ? "s" : ""} · {meetings} meetings this month{plan === "FREE" ? " / 5" : ""}</div>
              {used !== null && (
                <div className="mt-2 h-1.5 w-40 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", used >= 100 ? "bg-red-400" : "brand-gradient")} style={{ width: `${used}%` }} />
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-border bg-muted/30 p-1 text-sm">
              {(["USD", "INR"] as const).map((c) => (
                <button key={c} onClick={() => setCurrency(c)} className={cn("rounded-md px-3 py-1.5 transition-colors", currency === c ? "brand-gradient text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                  {c === "USD" ? "$ USD (Stripe)" : "₹ INR (Razorpay)"}
                </button>
              ))}
            </div>
            {provider === "stripe" && isAdmin && <Button variant="outline" onClick={() => go("/api/billing/portal")}>Manage subscription</Button>}
          </div>
        </CardBody>
      </Card>
      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="grid gap-5 md:grid-cols-3">
        {PLAN_CARDS.map((p) => {
          const key = p.key.toUpperCase();
          const price = currency === "INR" ? p.inr : p.usd;
          const ok = provider_ === "stripe" ? configured.stripe : configured.razorpay;
          const isCurrent = key === plan;
          const popular = "popular" in p && p.popular && !isCurrent;
          return (
            <Card
              key={p.key}
              className={cn("relative flex flex-col transition-transform", isCurrent ? "border-brand/50" : popular ? "glow-brand md:-translate-y-1.5" : "hover:-translate-y-0.5 hover:shadow-md")}
            >
              {popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="brand-gradient border-transparent px-2.5 py-1 text-white shadow-soft"><Sparkles className="mr-1 h-3 w-3" /> Most popular</Badge>
                </div>
              )}
              <CardBody className="flex flex-1 flex-col space-y-4 pt-6">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">{p.name}</h3>
                    {isCurrent && <Badge tone="brand">current</Badge>}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{p.blurb}</p>
                </div>
                <div className="text-3xl font-bold tracking-tight">
                  {price === 0 ? "Free" : `${currency === "INR" ? "₹" : "$"}${price}`}
                  <span className="text-sm font-normal text-muted-foreground">{price ? " /user/mo" : ""}</span>
                </div>
                <ul className="flex-1 space-y-2 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> <span className="text-muted-foreground">{f}</span>
                    </li>
                  ))}
                </ul>
                {key !== "FREE" && key !== plan && isAdmin && (
                  <Button variant={popular ? "brand" : "outline"} className="w-full" disabled={!ok} onClick={() => go("/api/billing/checkout", { plan: key, provider: provider_ })}>
                    {ok ? `Upgrade to ${p.name}` : `${provider_ === "stripe" ? "Stripe" : "Razorpay"} not configured`}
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
