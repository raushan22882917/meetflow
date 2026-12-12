import { describe, expect, it } from "vitest";
import { wakeQuestion, STUCK, YES, NO, wavRms } from "../worker/src/listen";

describe("worker listening helpers", () => {
  it("hears the bot's name however speech recognition spells it", () => {
    for (const n of ["Mishka", "Mishra", "Misha", "MeetFlow"]) expect(wakeQuestion(`${n}, what is the code word`)).toBe("what is the code word");
  });
  it("ignores speech not addressed to the bot", () => {
    expect(wakeQuestion("what is the code word")).toBeNull();
  });
  it("spots people getting stuck, in English and Hinglish", () => {
    for (const t of ["I don't know", "honestly I'm not sure", "mujhe nahi pata", "pata nahi yaar", "we are stuck here"]) expect(STUCK.test(t)).toBe(true);
    expect(STUCK.test("let us move to the next topic")).toBe(false);
  });
  it("reads a permission reply", () => {
    expect(YES.test("yes go ahead")).toBe(true);
    expect(YES.test("haan bolo")).toBe(true);
    expect(NO.test("no wait")).toBe(true);
    expect(NO.test("ruko")).toBe(true);
  });
  it("measures silence vs sound in a WAV", () => {
    const hdr = Buffer.alloc(44);
    const quiet = Buffer.concat([hdr, Buffer.alloc(2000)]);
    const loud = Buffer.alloc(2000); for (let i = 0; i < 1000; i++) loud.writeInt16LE(i % 2 ? 8000 : -8000, 2 * i);
    expect(wavRms(quiet)).toBe(0);
    expect(wavRms(Buffer.concat([hdr, loud]))).toBeGreaterThan(7000);
  });
});

import { botLiveInstruction } from "../src/lib/gemini/bot-live";
describe("bot live instruction", () => {
  it("tells the bot to stay silent unless addressed and carries the notes", () => {
    const t = botLiveInstruction({ title: "Weekly sync", notes: "## a.txt\nThe code word is BLUEBIRD.", hostNotes: "Keep answers short." });
    expect(t).toContain("Weekly sync");
    expect(t).toContain("Stay silent by default");
    expect(t).toContain("BLUEBIRD");
    expect(t).toContain("Keep answers short.");
    expect(t).toContain("request_to_speak");
  });
  it("says so when there are no notes", () => {
    expect(botLiveInstruction({ title: "x", notes: "" })).toContain("no files have been shared yet");
  });
});
