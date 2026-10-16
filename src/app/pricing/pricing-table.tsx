"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { COMPARE, PLAN_CARDS } from "@/components/plan-cards";

export function PricingTable() {
  const [cur, setCur] = useState<"USD" | "INR">("USD");
  useEffect(() => { try { if (Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith("Asia/Kolkata")) setCur("INR"); } catch {} }, []);
  return (
    <>
      <div className="mt-8 flex justify-center">
        <div className="inline-flex rounded-full border border-border bg-card/50 p-1 text-sm">
          {(["USD", "INR"] as const).map((c) => <button key={c} onClick={() => setCur(c)} className={`rounded-full px-4 py-1.5 ${cur === c ? "bg-primary text-primary-foreground" : ""}`}>{c === "USD" ? "$ USD" : "₹ INR"}</button>)}
        </div>
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {PLAN_CARDS.map((p) => {
          const price = cur === "INR" ? p.inr : p.usd;
          return (
            <div key={p.key} className={`relative flex flex-col rounded-2xl border bg-card/50 p-6 ${p.popular ? "border-foreground/40 bg-card shadow-2xl" : "border-border"}`}>
              {p.popular && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-medium text-primary-foreground">Most popular</span>}
              <h3 className="font-display text-2xl">{p.name}</h3>
              <p className="text-sm text-muted-foreground">{p.blurb}</p>
              <div className="my-5 font-display text-5xl">{price === 0 ? (cur === "INR" ? "₹0" : "$0") : `${cur === "INR" ? "₹" : "$"}${price}`}<span className="text-sm font-normal text-muted-foreground">{price ? " / user / month" : " forever"}</span></div>
              <ul className="mb-6 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><span className="text-emerald-400">✓</span>{f}</li>)}</ul>
              <Link href="/signup" className={`rounded-md px-4 py-2.5 text-center text-sm font-medium transition-colors ${p.popular ? "bg-primary text-primary-foreground shadow-md hover:bg-primary/90" : "border border-border bg-muted/30 hover:bg-muted/70"}`}>{p.key === "free" ? "Start free" : `Get ${p.name}`}</Link>
            </div>
          );
        })}
      </div>
      <div className="mt-14 overflow-x-auto rounded-2xl border border-border bg-card/50">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left"><tr><th className="p-3">Compare</th><th className="p-3">Free</th><th className="p-3">Pro</th><th className="p-3">Business</th></tr></thead>
          <tbody className="divide-y divide-border">{COMPARE.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`p-3 ${i === 0 ? "font-medium" : ""}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
