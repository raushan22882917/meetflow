import { describe, expect, it } from "vitest";
import { parseFullNotes } from "../src/lib/full-notes";

const good = { sections: [{ heading: "Pricing page", points: ["Priya owns it, due Wednesday"] }], next_steps: ["Send docs to partners"] };
describe("full notes parsing", () => {
  it("reads plain JSON", () => { expect(parseFullNotes(JSON.stringify(good)).sections[0].heading).toBe("Pricing page"); });
  it("reads JSON wrapped in prose and code fences, with braces inside strings", () => {
    const text = "Sure! Here are the notes:\n```json\n" + JSON.stringify({ ...good, next_steps: ["Check {draft} wording"] }) + "\n```\nLet me know.";
    expect(parseFullNotes(text).next_steps[0]).toBe("Check {draft} wording");
  });
  it("defaults missing next steps and rejects unusable replies", () => {
    expect(parseFullNotes(JSON.stringify({ sections: good.sections })).next_steps).toEqual([]);
    expect(() => parseFullNotes("I could not do that")).toThrow();
    expect(() => parseFullNotes('{"sections": []}')).toThrow();
    expect(() => parseFullNotes('{"sections": [{"heading": "x"')).toThrow();
  });
});
