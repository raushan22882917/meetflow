import { describe, expect, it } from "vitest";
import { stageIndex } from "../src/app/(app)/meetings/[id]/lifecycle-stage";

describe("meeting lifecycle stage", () => {
  it("walks scheduled → recording → ended → processing → ready", () => {
    expect(stageIndex("SCHEDULED", false, true)).toBe(0);
    expect(stageIndex("RECORDING", false, true)).toBe(1);
    expect(stageIndex("PROCESSING", false, true)).toBe(2);
    expect(stageIndex("PROCESSING", true, true)).toBe(3);
    expect(stageIndex("DONE", true, true)).toBe(4);
    expect(stageIndex("REVIEW", true, true)).toBe(4);
  });
  it("pins a failure to the stage that failed", () => {
    expect(stageIndex("FAILED", false, true)).toBe(1); // bot never produced a transcript
    expect(stageIndex("FAILED", true, true)).toBe(3); // extraction failed
    expect(stageIndex("FAILED", true, false)).toBe(3);
  });
});
