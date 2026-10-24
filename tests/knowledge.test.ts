import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { chunkText, docxText, kindOf, pptxText } from "../src/lib/knowledge";
import { rank } from "../src/lib/ask";
import { isQuestion } from "../worker/src/chatbot";

const zip = async (files: Record<string, string>) => {
  const z = new JSZip();
  for (const [n, c] of Object.entries(files)) z.file(n, c);
  return Buffer.from(await z.generateAsync({ type: "uint8array" }));
};

describe("knowledge files", () => {
  it("knows which files it can read", () => {
    expect(kindOf("Deck.PPTX")).toBe("pptx");
    expect(kindOf("a.pdf")).toBe("pdf");
    expect(kindOf("notes.md")).toBe("text");
    expect(kindOf("old.ppt")).toBeNull();
  });
  it("reads slides in numeric order with notes", async () => {
    const b = await zip({
      "ppt/slides/slide10.xml": "<a:t>Ten</a:t>",
      "ppt/slides/slide2.xml": "<a:t>Pricing</a:t><a:t>Pro is 999</a:t>",
      "ppt/notesSlides/notesSlide2.xml": "<a:t>Say GST extra</a:t>",
    });
    const t = await pptxText(b);
    expect(t.indexOf("Slide 2")).toBeLessThan(t.indexOf("Slide 10"));
    expect(t).toContain("Pro is 999");
    expect(t).toContain("Notes: Say GST extra");
  });
  it("reads word paragraphs", async () => {
    const b = await zip({ "word/document.xml": "<w:p><w:t>Refunds in 7 days</w:t></w:p><w:p><w:t>&amp; no questions</w:t></w:p>" });
    expect(await docxText(b)).toBe("Refunds in 7 days\n& no questions");
  });
  it("chunks long text and finds the right chunk for a question", () => {
    const text = Array.from({ length: 40 }, (_, i) => `Section ${i}. Filler sentence about onboarding steps number ${i}.`).join("\n\n") + "\n\nThe refund window is 7 days from purchase for the Pro plan.";
    const chunks = chunkText(text).map((t) => ({ text: t }));
    expect(chunks.length).toBeGreaterThan(2);
    expect(rank(chunks, "What is the refund window?", 1)[0].text).toContain("refund window is 7 days");
  });
});

describe("chat question detection", () => {
  it.each(["What is the price of Pro?", "kya refund milta hai", "pricing kitna hai?", "क्या यह फ्री है", "can you share the deck", "@Notemaker what is the refund policy", "How do I invite my team"])("treats %s as a question", (q) => expect(isQuestion(q)).toBe(true));
  it.each(["hello everyone", "thanks!", "good morning", "ok", "I agree with that point", "+1"])("ignores %s", (q) => expect(isQuestion(q)).toBe(false));
});

import { replyModeFor } from "../src/lib/knowledge";
describe("reply mode", () => {
  it("meeting setting wins, otherwise the workspace default", () => {
    expect(replyModeFor({ botReply: "any" }, false)).toBe("any");
    expect(replyModeFor({ botReply: "off" }, true)).toBe("off");
    expect(replyModeFor({ botReply: null }, true)).toBe("files");
    expect(replyModeFor({ botReply: null }, false)).toBe("off");
    expect(replyModeFor({ botReply: "junk" }, true)).toBe("files");
  });
});
