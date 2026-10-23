import { describe, expect, it } from "vitest";
import { actionSchema, automationInput, matches, render } from "../src/lib/automations";

describe("automation rules", () => {
  const meeting = { type: "sales", taskCount: 3, unassigned: 1, text: "we should discuss pricing and the competitor-x offer" };
  it("renders placeholders and blanks unknown ones", () => {
    expect(render("Recap: {{meeting.title}} ({{ meeting.tasks }}) {{nope}}", { "meeting.title": "Sync", "meeting.tasks": "3" })).toBe("Recap: Sync (3) ");
  });
  it("matches on type, keyword, task count and unassigned work", () => {
    expect(matches({ meetingTypes: ["sales"], keywords: ["pricing"], minTasks: 2, hasUnassigned: true }, { meeting })).toBe(true);
    expect(matches({ meetingTypes: ["standup"] }, { meeting })).toBe(false);
    expect(matches({ keywords: ["refund"] }, { meeting })).toBe(false);
    expect(matches({ minTasks: 5 }, { meeting })).toBe(false);
    expect(matches({ hasUnassigned: true }, { meeting: { ...meeting, unassigned: 0 } })).toBe(false);
    expect(matches({ priority: "HIGH" }, { task: { priority: "LOW" } })).toBe(false);
    expect(matches({}, { meeting })).toBe(true);
  });
  it("validates actions and rejects unknown fields or empty rules", () => {
    expect(actionSchema.safeParse({ type: "webhook", url: "https://hooks.example.com/x" }).success).toBe(true);
    expect(actionSchema.safeParse({ type: "email", to: "everyone@else", subject: "s", body: "b" }).success).toBe(false);
    expect(automationInput.safeParse({ name: "x", trigger: "meeting.processed", actions: [] }).success).toBe(false);
    expect(automationInput.safeParse({ name: "x", trigger: "meeting.processed", conditions: { evil: 1 }, actions: [{ type: "inbox", to: "organizer", text: "t" }] }).success).toBe(false);
  });
});
