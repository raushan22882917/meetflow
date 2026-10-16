"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PLAN_CARDS } from "@/components/plan-cards";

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
  return (
    <div className="space-y-4">
      <Card><CardBody className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="text-sm text-muted-foreground">Current plan</div><div className="text-2xl font-bold">{plan[0] + plan.slice(1).toLowerCase()} {periodEnd && <span className="text-sm font-normal text-muted-foreground">renews {periodEnd}</span>}</div><div className="text-xs text-muted-foreground">{seats} seat{seats > 1 ? "s" : ""} · {meetings} meetings this month{plan === "FREE" ? " / 5" : ""}</div></div>
        <div className="flex gap-2">
          <div className="flex rounded-md border border-border text-sm">{(["USD", "INR"] as const).map((c) => <button key={c} onClick={() => setCurrency(c)} className={`px-3 py-1 ${currency === c ? "bg-primary text-primary-foreground" : ""}`}>{c === "USD" ? "$ USD (Stripe)" : "₹ INR (Razorpay)"}</button>)}</div>
          {provider === "stripe" && isAdmin && <Button variant="outline" onClick={() => go("/api/billing/portal")}>Manage subscription</Button>}
        </div>
      </CardBody></Card>
      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {PLAN_CARDS.map((p) => {
          const key = p.key.toUpperCase();
          const price = currency === "INR" ? p.inr : p.usd;
          const ok = provider_ === "stripe" ? configured.stripe : configured.razorpay;
          return (
            <Card key={p.key} className={key === plan ? "border-primary" : ""}><CardBody className="space-y-3">
              <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">{p.name}</h3>{key === plan && <Badge tone="violet">current</Badge>}</div>
              <div className="text-3xl font-bold">{price === 0 ? "Free" : `${currency === "INR" ? "₹" : "$"}${price}`}<span className="text-sm font-normal text-muted-foreground">{price ? " /user/mo" : ""}</span></div>
              <ul className="space-y-1 text-sm">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              {key !== "FREE" && key !== plan && isAdmin && <Button className="w-full" disabled={!ok} onClick={() => go("/api/billing/checkout", { plan: key, provider: provider_ })}>{ok ? `Upgrade to ${p.name}` : `${provider_ === "stripe" ? "Stripe" : "Razorpay"} not configured`}</Button>}
            </CardBody></Card>
          );
        })}
      </div>
    </div>
  );
}
