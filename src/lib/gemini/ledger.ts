/**
 * Voice ledger: a spoken business record ("Raju ko 40 boxes deliver kiye, 12000 rupaye") becomes a ledger entry.
 * Entries live in the audit log (action "ledger.entry"), so no schema change is needed and every entry is tamper-evident history.
 * Pure rules are kept here so they can be unit-tested; the database work is in tools.ts.
 */

export const LEDGER_KINDS = ["delivery", "sale", "payment", "expense", "visit", "claim", "check"] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export type LedgerInput = {
  kind?: unknown; party?: unknown; item?: unknown; quantity?: unknown; unit?: unknown; amountInr?: unknown; note?: unknown; heardConfidence?: unknown;
};

export type LedgerEntry = { kind: LedgerKind; party: string; item: string; quantity: number | null; unit: string | null; amountInr: number | null; note: string | null };

/** Above these an entry needs a second person's approval (out-of-policy). */
export const LEDGER_LIMITS = { amountInr: 50_000, quantity: 500 };

const clean = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 120) : "");
const num = (v: unknown) => { const n = typeof v === "string" ? Number(v.replace(/[, ]/g, "")) : Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };

export function normalizeLedger(i: LedgerInput): { entry: LedgerEntry; missing: string[] } {
  const kind = (LEDGER_KINDS as readonly string[]).includes(String(i.kind)) ? (String(i.kind) as LedgerKind) : "delivery";
  const entry: LedgerEntry = {
    kind, party: clean(i.party), item: clean(i.item), quantity: num(i.quantity), unit: clean(i.unit) || null,
    amountInr: num(i.amountInr), note: clean(i.note) || null,
  };
  const missing: string[] = [];
  if (!entry.party) missing.push("who it is for or from (party name)");
  const money = kind === "payment" || kind === "expense";
  if (!money && !entry.item) missing.push("what the item is");
  if (!money && entry.quantity === null) missing.push("the quantity");
  if (money && entry.amountInr === null) missing.push("the amount in rupees");
  return { entry, missing };
}

export function ledgerPolicyReasons(e: LedgerEntry): string[] {
  const r: string[] = [];
  if (e.amountInr !== null && e.amountInr > LEDGER_LIMITS.amountInr) r.push(`The amount ₹${e.amountInr.toLocaleString("en-IN")} is above the ₹${LEDGER_LIMITS.amountInr.toLocaleString("en-IN")} limit for a single voice entry.`);
  if (e.quantity !== null && e.quantity > LEDGER_LIMITS.quantity) r.push(`The quantity ${e.quantity} is above the limit of ${LEDGER_LIMITS.quantity} for a single voice entry.`);
  return r;
}

export function describeLedger(e: LedgerEntry): string {
  const unit = e.unit && !e.item.toLowerCase().includes(e.unit.toLowerCase()) ? e.unit : null; // "40 boxes boxes" reads badly
  const qty = e.quantity !== null ? `${e.quantity}${unit ? " " + unit : ""} ` : "";
  const amt = e.amountInr !== null ? `, ₹${e.amountInr.toLocaleString("en-IN")}` : "";
  const what = e.item ? `${qty}${e.item}` : qty.trim();
  return `Record a ${e.kind}: ${what ? what + " " : ""}${e.kind === "payment" || e.kind === "sale" ? "with" : "for"} ${e.party}${amt}${e.note ? ` (${e.note})` : ""}.`;
}

export const sameEntry = (a: Pick<LedgerEntry, "kind" | "party" | "item" | "quantity" | "amountInr">, b: Pick<LedgerEntry, "kind" | "party" | "item" | "quantity" | "amountInr">) =>
  a.kind === b.kind && a.party.toLowerCase() === b.party.toLowerCase() && a.item.toLowerCase() === b.item.toLowerCase() && a.quantity === b.quantity && a.amountInr === b.amountInr;
