import { describe, expect, it } from "vitest";
import { questionFor, transcribeClip } from "@/lib/clip-stt";

describe("questionFor", () => {
  it("returns the question when the bot is addressed by name", () => {
    expect(questionFor("Mishka, what is the launch test code word?")).toBe("what is the launch test code word?");
    expect(questionFor("hey meetflow bot when does the free period end")).toBe("when does the free period end");
    expect(questionFor("Notemaker what is the demo date")).toBe("what is the demo date");
  });
  it("answers to Mishka and common mis-hearings", () => {
    expect(questionFor("Mishka what time is the demo")).toBe("what time is the demo");
    expect(questionFor("hey Misha, when does the free period end")).toBe("when does the free period end");
  });
  it("ignores talk that does not address the bot", () => {
    expect(questionFor("what is the launch test code word?")).toBeNull();
    expect(questionFor("we should ship the update today")).toBeNull();
  });
  it("needs a real question after the name", () => {
    expect(questionFor("MeetFlow")).toBeNull();
    expect(questionFor("meetflow ok")).toBeNull();
  });
  it("joins a name said at the end of the previous clip", () => {
    expect(questionFor("what is the code word", "alright MeetFlow")).toBe("what is the code word");
  });
});

describe("transcribeClip", () => {
  it("returns the words from Gemini", async () => {
    process.env.GEMINI_API_KEY = "k";
    const f = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: " hello  there " }] } }] }), { status: 200 })) as typeof fetch;
    expect(await transcribeClip("AAAA", f)).toBe("hello there");
  });
  it("fails clearly when Gemini errors", async () => {
    process.env.GEMINI_API_KEY = "k";
    const f = (async () => new Response("no", { status: 500 })) as typeof fetch;
    await expect(transcribeClip("AAAA", f)).rejects.toThrow(/failed \(500\)/);
  });
});
