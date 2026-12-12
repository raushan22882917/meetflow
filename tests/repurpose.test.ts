import { describe, expect, it } from "vitest";
import { CHANNELS, isAudience, isChannel, isLanguage, repurposePrompt } from "../src/lib/repurpose";

describe("repurpose", () => {
  it("builds a prompt that fixes audience, language and channel and forbids invention", () => {
    const p = repurposePrompt({ audience: "customer", language: "hinglish", channel: "whatsapp" });
    expect(p).toContain("WhatsApp");
    expect(p).toContain("Hinglish");
    expect(p).toContain("non-technical customer");
    expect(p).toContain("Never invent");
    expect(p).toContain(String(CHANNELS.whatsapp.max));
  });
  it("validates choices", () => {
    expect(isAudience("client")).toBe(true);
    expect(isAudience("x")).toBe(false);
    expect(isLanguage("tanglish")).toBe(true);
    expect(isChannel("fax")).toBe(false);
  });
});

describe("prompt formatting rules", () => {
  it("keeps WhatsApp formatting and scripts clean", () => {
    const p = repurposePrompt({ audience: "customer", language: "hindi", channel: "whatsapp" });
    expect(p).toContain("single asterisks");
    expect(p).toContain("two scripts at once");
  });
});
