import { describe, expect, it } from "vitest";
import { consentText } from "../src/lib/bot/consent";

describe("bot chat announcement", () => {
  it("uses the built-in announcement for blank or legacy settings", () => {
    for (const v of [undefined, "", "Notemaker Bot is recording and transcribing this meeting to capture action items."]) {
      const t = consentText(v);
      expect(t).toContain("recording and transcribing");
      expect(t).toContain("Jira");
      expect(t).toContain("Slack");
      expect(t.split("\n").length).toBeGreaterThanOrEqual(4);
      expect(t).toMatch(/https:\/\/\S+/);
    }
  });
  it("keeps a custom message and adds the link", () => {
    const t = consentText("Hello, this call is recorded for notes.");
    expect(t.startsWith("Hello, this call is recorded for notes.")).toBe(true);
    expect(t).toContain("Powered by Notemaker");
  });
});
