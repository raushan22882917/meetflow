"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { COMPARE, PLAN_CARDS, defaultCurrency, money, type Currency } from "@/components/plan-cards";

export function PricingTable() {
  const [yearly, setYearly] = useState(false);
  const [cur, setCur] = useState<Currency>("INR");
  useEffect(() => { try { setCur(defaultCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone)); } catch { /* keep INR */ } }, []);
  return (
    <>
      <div className="mt-8 flex flex-col items-center gap-2">
        <div className="inline-flex rounded-full border border-border bg-card/50 p-1 text-sm" role="group" aria-label="Billing period">
          {([false, true] as const).map((y) => <button key={String(y)} aria-pressed={yearly === y} onClick={() => setYearly(y)} className={`rounded-full px-4 py-1.5 ${yearly === y ? "bg-primary text-primary-foreground" : ""}`}>{y ? "Yearly" : "Monthly"}</button>)}
        </div>
        <div className="inline-flex rounded-full border border-border bg-card/50 p-1 text-sm" role="group" aria-label="Currency">
          {(["INR", "USD"] as const).map((c) => <button key={c} aria-pressed={cur === c} onClick={() => setCur(c)} className={`rounded-full px-4 py-1.5 ${cur === c ? "bg-primary text-primary-foreground" : ""}`}>{c === "INR" ? "₹ INR" : "$ USD"}</button>)}
        </div>
        <p className="text-xs text-muted-foreground">Yearly saves two months. {cur === "INR" ? "Prices include 18% GST, paid by UPI, card or netbanking." : "Paid in US dollars with PayPal. One payment per period, no automatic renewal."}</p>
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {PLAN_CARDS.map((p) => {
          const price = cur === "INR" ? (yearly ? p.inrYear : p.inr) : yearly ? p.usdYear : p.usd;
          return (
            <div key={p.key} className={`relative flex flex-col rounded-2xl border bg-card/50 p-6 ${p.popular ? "border-foreground/40 bg-card shadow-2xl" : "border-border"}`}>
              {p.popular && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-medium text-primary-foreground">Most popular</span>}
              <h3 className="font-display text-2xl">{p.name}</h3>
              <p className="text-sm text-muted-foreground">{p.blurb}</p>
              <div className="my-5 font-display text-5xl">{money(cur, price)}<span className="text-sm font-normal text-muted-foreground">{price === 0 ? " forever" : yearly ? " / year" : " / month"}</span></div>
              <ul className="mb-6 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><span className="text-emerald-400">✓</span>{f}</li>)}</ul>
              <Link href="/signup" className={`rounded-md px-4 py-2.5 text-center text-sm font-medium transition-colors ${p.popular ? "bg-primary text-primary-foreground shadow-md hover:bg-primary/90" : "border border-border bg-muted/30 hover:bg-muted/70"}`}>{p.key === "free" ? "Start free" : `Get ${p.name}`}</Link>
            </div>
          );
        })}
      </div>
      <div className="mt-14 overflow-x-auto rounded-2xl border border-border bg-card/50">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left"><tr><th className="p-3">Compare</th>{PLAN_CARDS.map((p) => <th key={p.key} className="p-3">{p.name}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">{COMPARE.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`p-3 ${i === 0 ? "font-medium" : ""}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
