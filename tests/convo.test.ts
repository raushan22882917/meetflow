import { describe, expect, it } from "vitest";
import { Convo, buildTranscript, shift } from "../worker/src/convo";

const seg = (speaker: string, text: string, start: number) => ({ speaker, text, start, end: start + 1 });

describe("bot conversation in the transcript", () => {
  it("records chat and spoken lines on one clock", () => {
    const c = new Convo();
    c.line("Asha (chat)", "  what is the code word?  ");
    c.line("Mishka (chat)", "BLUEBIRD");
    c.line("Mishka", "   ");
    expect(c.lines.map((l) => l.speaker)).toEqual(["Asha (chat)", "Mishka (chat)"]);
    expect(c.lines[0].text).toBe("what is the code word?");
  });
  it("moves segments from another clock onto the main one", () => {
    const out = shift([seg("Mishka", "hi", 2)], 10_000, 4_000);
    expect(out[0].start).toBe(8);
    expect(shift([seg("a", "x", 1)], 0, 5_000)[0].start).toBe(0); // never negative
  });
  it("merges people, bot speech and chat in time order", () => {
    const t = buildTranscript({
      recorded: [seg("Speaker 1", "hello", 1), seg("Speaker 2", "mishka what is the code", 10)],
      liveSpeech: [seg("Speaker", "ignored guess", 2)],
      botSpoken: [seg("Mishka", "The code word is BLUEBIRD", 12)],
      chat: [seg("Asha (chat)", "and the date?", 15), seg("Mishka (chat)", "9 January 2027", 16)],
    });
    expect(t.map((x) => x.speaker)).toEqual(["Speaker 1", "Speaker 2", "Mishka", "Asha (chat)", "Mishka (chat)"]);
  });
  it("falls back to live speech when nothing was recorded", () => {
    const t = buildTranscript({ recorded: [], liveSpeech: [seg("Speaker", "we heard this", 3)], botSpoken: [], chat: [seg("Mishka (chat)", "hi", 5)] });
    expect(t.map((x) => x.text)).toEqual(["we heard this", "hi"]);
  });
});
