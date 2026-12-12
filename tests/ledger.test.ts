import { describe, expect, it } from "vitest";
import { describeLedger, ledgerPolicyReasons, normalizeLedger, sameEntry } from "../src/lib/gemini/ledger";

describe("voice ledger rules", () => {
  it("normalises a spoken delivery", () => {
    const { entry, missing } = normalizeLedger({ kind: "delivery", party: "  Raju ", item: "boxes", quantity: "40", unit: "boxes", amountInr: "12,000" });
    expect(missing).toEqual([]);
    expect(entry.quantity).toBe(40);
    expect(entry.amountInr).toBe(12000);
    expect(describeLedger(entry)).toContain("Raju");
  });
  it("asks for what is missing instead of guessing", () => {
    expect(normalizeLedger({ party: "Raju" }).missing.length).toBe(2);
    expect(normalizeLedger({ kind: "payment", party: "Raju" }).missing[0]).toMatch(/amount/);
    expect(normalizeLedger({ item: "x", quantity: 1 }).missing[0]).toMatch(/party/);
  });
  it("flags out-of-policy entries", () => {
    expect(ledgerPolicyReasons(normalizeLedger({ party: "A", item: "b", quantity: 600 }).entry)).toHaveLength(1);
    expect(ledgerPolicyReasons(normalizeLedger({ kind: "payment", party: "A", amountInr: 90000 }).entry)).toHaveLength(1);
    expect(ledgerPolicyReasons(normalizeLedger({ party: "A", item: "b", quantity: 5 }).entry)).toHaveLength(0);
  });
  it("spots duplicates ignoring case", () => {
    const a = normalizeLedger({ party: "Raju", item: "Boxes", quantity: 40 }).entry;
    const b = normalizeLedger({ party: "raju", item: "boxes", quantity: 40 }).entry;
    expect(sameEntry(a, b)).toBe(true);
    expect(sameEntry(a, { ...b, quantity: 41 })).toBe(false);
  });
});

describe("read-back wording", () => {
  it("does not repeat the unit when the item already says it", () => {
    const { entry } = normalizeLedger({ party: "Raju", item: "boxes", quantity: 40, unit: "boxes" });
    expect(describeLedger(entry)).toContain("40 boxes for Raju");
    expect(describeLedger(entry)).not.toContain("boxes boxes");
    expect(describeLedger(normalizeLedger({ party: "Raju", item: "rice", quantity: 5, unit: "kg" }).entry)).toContain("5 kg rice");
  });
});
