import { beforeEach, describe, expect, it, vi } from "vitest";

// Two workspaces: ws1 has alice; bob only belongs to ws2.
const mem = vi.hoisted(() => ({
  memberships: [
    { workspaceId: "ws1", userId: "u-alice", email: "alice@example.com" },
    { workspaceId: "ws2", userId: "u-bob", email: "bob@example.com" },
  ],
  notified: [] as { workspaceId: string; userId: string; text: string }[],
  emails: [] as { to: string; html: string }[],
  meetings: [] as any[],
  admins: ["u-boss", "u-me"] as string[],
  journal: [] as any[],
  seq: 0,
}));

vi.mock("../src/lib/db", () => ({
  db: {
    membership: {
      findMany: async ({ where }: any) => mem.admins.filter((id) => id !== where.userId.not).map((userId) => ({ userId })),
      findFirst: async ({ where }: any) => {
        const m = mem.memberships.find((x) => x.workspaceId === where.workspaceId && x.email === where.user?.email);
        return m ? { userId: m.userId } : null;
      },
    },
    meeting: {
      findFirst: async ({ where }: any) => {
        if (where.title) {
          return mem.meetings.find((m) => m.workspaceId === where.workspaceId && m.status === where.status && m.title.toLowerCase() === where.title.equals.toLowerCase() && m.scheduledAt >= where.scheduledAt.gte && m.scheduledAt <= where.scheduledAt.lte) ?? null;
        }
        return mem.meetings.find((m) => m.id === where.id && m.workspaceId === where.workspaceId) ?? null;
      },
      create: async ({ data }: any) => { const m = { id: data.id ?? `m${++mem.seq}`, ...data }; mem.meetings.push(m); return m; },
      update: async ({ where, data }: any) => Object.assign(mem.meetings.find((m) => m.id === where.id), data),
      updateMany: async ({ where, data }: any) => { mem.meetings.filter((m) => m.id === where.id).forEach((m) => Object.assign(m, data)); return { count: 1 }; },
      delete: async ({ where }: any) => { mem.meetings = mem.meetings.filter((m) => m.id !== where.id); },
      deleteMany: async ({ where }: any) => { mem.meetings = mem.meetings.filter((m) => m.id !== where.id); return { count: 1 }; },
    },
    auditLog: {
      create: async ({ data }: any) => { if (data.id && mem.journal.some((x) => x.id === data.id)) throw new Error("Unique constraint failed on id"); const r = { id: `a${++mem.seq}`, createdAt: new Date(), ...data }; mem.journal.push(r); return r; },
      findMany: async ({ where }: any) => mem.journal.filter((r) => (where.actorId === undefined || r.actorId === where.actorId) && (where.workspaceId === undefined || r.workspaceId === where.workspaceId) && where.action.in.includes(r.action)).reverse(),
    },
    // Must never be used for recipients: it would search every account on the site.
    user: { findUnique: async () => { throw new Error("global user lookup used"); } },
  },
}));
vi.mock("../src/lib/notify-inbox", () => ({ notifyUser: async (n: any) => { mem.notified.push(n); } }));
vi.mock("../src/lib/comms/email", () => ({ sendWorkspaceEmail: async (_ws: string, to: string, _s: string, html: string) => { mem.emails.push({ to, html }); } }));
vi.mock("../src/lib/comms/slack", () => ({ postMeetingSummary: vi.fn() }));
vi.mock("../src/lib/ask", () => ({ askMeetings: vi.fn() }));
vi.mock("../src/lib/knowledge", () => ({ searchKnowledgeSemantic: vi.fn() }));
vi.mock("../src/lib/ai/gemini", () => ({ geminiChat: vi.fn(), recordGeminiUsage: vi.fn() }));
const cal = vi.hoisted(() => ({ checkCalendarAvailability: vi.fn(async (): Promise<Record<string, { start: string; end: string }[]>> => ({})), findCommonSlots: vi.fn(async () => [] as { start: string; end: string }[]), cancelCalendarEvent: vi.fn(), createCalendarEvent: vi.fn(async () => ({ eventId: "ev1", htmlLink: "l", meetUrl: "https://meet.test/x" })), rescheduleCalendarEvent: vi.fn() }));
vi.mock("../src/lib/calendar", () => ({ ...cal }));
vi.mock("../src/lib/bot", () => ({ startBot: vi.fn(), botProvider: vi.fn() }));
vi.mock("../src/lib/full-notes", () => ({ generateFullNotes: vi.fn() }));
vi.mock("../src/lib/service", () => ({}));
vi.mock("../src/lib/audit", () => ({ audit: vi.fn() }));

const { executeGeminiTool, workspaceMemberByEmail } = await import("../src/lib/gemini/tools");

const ctx = { workspaceId: "ws1", userId: "u-me", userEmail: "me@example.com", userName: "Me", role: "MEMBER" as const, plan: "PRO" as const };
/** Runs a write tool the way the model must: ask, then repeat with the token. */
async function confirmed(tool: string, args: Record<string, unknown>, c = ctx): Promise<any> {
  const first: any = await executeGeminiTool(c, tool, args);
  if (!first?.needsConfirmation) return first;
  return executeGeminiTool(c, tool, { ...args, confirmed: true, confirmationToken: first.confirmationToken });
}
const send = (args: Record<string, unknown>) => confirmed("send_notification", args);

beforeEach(() => { mem.notified.length = 0; mem.emails.length = 0; mem.meetings = []; mem.journal = []; mem.admins = ["u-boss", "u-me"]; vi.clearAllMocks(); cal.checkCalendarAvailability.mockResolvedValue({}); cal.findCommonSlots.mockResolvedValue([]); });

describe("gemini send_notification", () => {
  it("notifies a member of the same workspace by email", async () => {
    expect(await send({ channel: "inbox", toEmail: "Alice@Example.com ", message: "hi" })).toEqual({ ok: true, channel: "inbox", userId: "u-alice" });
    expect(mem.notified).toEqual([expect.objectContaining({ workspaceId: "ws1", userId: "u-alice" })]);
  });

  it("can't reach or detect an account in another workspace", async () => {
    await expect(send({ channel: "inbox", toEmail: "bob@example.com", message: "hi" })).rejects.toThrow(/No member of this workspace/);
    await expect(send({ channel: "inbox", toEmail: "nobody@example.com", message: "hi" })).rejects.toThrow(/No member of this workspace/);
    expect(mem.notified).toHaveLength(0);
  });

  it("defaults to the caller when no email is given", async () => {
    await send({ channel: "inbox", message: "note to self" });
    expect(mem.notified[0].userId).toBe("u-me");
  });

  it("escapes HTML in email notifications", async () => {
    await send({ channel: "email", toEmail: "x@example.com", message: `<a href="https://evil.test">click</a>` });
    expect(mem.emails[0].html).toBe("<p>&lt;a href=&quot;https://evil.test&quot;&gt;click&lt;/a&gt;</p>");
  });

  it("asks for confirmation first and needs the Member role", async () => {
    expect(await executeGeminiTool(ctx, "send_notification", { channel: "inbox", message: "hi" })).toMatchObject({ needsConfirmation: true });
    await expect(executeGeminiTool({ ...ctx, role: "VIEWER" }, "send_notification", { message: "hi" })).rejects.toThrow(/Member role/);
  });

  it("member lookup is scoped to the workspace", async () => {
    expect(await workspaceMemberByEmail("ws2", "bob@example.com")).toEqual({ id: "u-bob" });
    expect(await workspaceMemberByEmail("ws1", "bob@example.com")).toBeNull();
  });
});

describe("server-enforced confirmation", () => {
  const args = { channel: "inbox", message: "hi" };

  it("refuses confirmed=true with no token and hands back a fresh one", async () => {
    const r: any = await executeGeminiTool(ctx, "send_notification", { ...args, confirmed: true });
    expect(r).toMatchObject({ needsConfirmation: true, blocked: "no confirmation token" });
    expect(mem.notified).toHaveLength(0);
  });

  it("refuses a forged token", async () => {
    const r: any = await executeGeminiTool(ctx, "send_notification", { ...args, confirmed: true, confirmationToken: "abc.def" });
    expect(r.blocked).toBe("invalid confirmation token");
    expect(mem.notified).toHaveLength(0);
  });

  it("refuses when the details changed after the read-back", async () => {
    const first: any = await executeGeminiTool(ctx, "send_notification", args);
    const r: any = await executeGeminiTool(ctx, "send_notification", { ...args, message: "something else", confirmed: true, confirmationToken: first.confirmationToken });
    expect(r.blocked).toBe("details changed since the read-back");
    expect(mem.notified).toHaveLength(0);
  });

  it("refuses a token minted for a different tool, user or workspace", async () => {
    const first: any = await executeGeminiTool(ctx, "send_notification", args);
    const other = await executeGeminiTool({ ...ctx, userId: "u-other" }, "send_notification", { ...args, confirmed: true, confirmationToken: first.confirmationToken }) as any;
    expect(other.blocked).toBe("confirmation was for a different action");
    const ws = await executeGeminiTool({ ...ctx, workspaceId: "ws2" }, "send_notification", { ...args, confirmed: true, confirmationToken: first.confirmationToken }) as any;
    expect(ws.blocked).toBe("confirmation was for a different action");
  });

  it("works once only", async () => {
    const first: any = await executeGeminiTool(ctx, "send_notification", args);
    const go = () => executeGeminiTool(ctx, "send_notification", { ...args, confirmed: true, confirmationToken: first.confirmationToken }) as Promise<any>;
    expect(await go()).toMatchObject({ ok: true });
    expect((await go()).blocked).toBe("confirmation already used");
    expect(mem.notified).toHaveLength(1);
  });

  it("applies to calendar writes too", async () => {
    const r: any = await executeGeminiTool(ctx, "create_meeting", { title: "Sync", startIso: "2030-01-01T10:00:00Z", confirmed: true });
    expect(r.needsConfirmation).toBe(true);
    expect(cal.createCalendarEvent).not.toHaveBeenCalled();
  });
});

describe("undo", () => {
  it("removes a meeting it just created, and its invite", async () => {
    const made = await confirmed("create_meeting", { title: "Sync", startIso: "2030-01-01T10:00:00Z", attendees: ["a@example.com"] });
    expect(made).toMatchObject({ ok: true, calendarSynced: true });
    expect(mem.meetings).toHaveLength(1);
    const undone = await confirmed("undo_last_action", {});
    expect(undone.ok).toBe(true);
    expect(cal.cancelCalendarEvent).toHaveBeenCalledWith("ws1", "ev1", "u-me");
    expect(mem.meetings).toHaveLength(0);
  });

  it("puts a rescheduled meeting back at its original time", async () => {
    const orig = new Date("2030-01-01T10:00:00Z");
    mem.meetings.push({ id: "m9", workspaceId: "ws1", title: "Standup", status: "SCHEDULED", scheduledAt: orig, startedAt: orig, durationSec: 1800, calendarEventId: "ev9", attendees: [] });
    await confirmed("reschedule_meeting", { meetingId: "m9", newStartIso: "2030-01-02T07:00:00Z" });
    expect(mem.meetings[0].scheduledAt.toISOString()).toBe("2030-01-02T07:00:00.000Z");
    await confirmed("undo_last_action", {});
    expect(mem.meetings[0].scheduledAt.toISOString()).toBe(orig.toISOString());
    expect(cal.rescheduleCalendarEvent).toHaveBeenLastCalledWith("ws1", "ev9", orig, new Date("2030-01-01T10:30:00Z"), "u-me");
  });

  it("brings back a cancelled meeting", async () => {
    const orig = new Date("2030-01-01T10:00:00Z");
    mem.meetings.push({ id: "m5", workspaceId: "ws1", title: "Review", status: "SCHEDULED", scheduledAt: orig, startedAt: orig, durationSec: null, calendarEventId: "ev5", attendees: [{ email: "a@example.com" }], type: "general", source: "BOT" });
    await confirmed("cancel_meeting", { meetingId: "m5" });
    expect(mem.meetings).toHaveLength(0);
    await confirmed("undo_last_action", {});
    expect(mem.meetings).toHaveLength(1);
    expect(mem.meetings[0]).toMatchObject({ title: "Review", status: "SCHEDULED", calendarEventId: "ev1" });
    expect(cal.createCalendarEvent).toHaveBeenCalledWith("ws1", expect.objectContaining({ attendees: ["a@example.com"] }), "u-me");
  });

  it("will not cancel a meeting that was already recorded", async () => {
    mem.meetings.push({ id: "m7", workspaceId: "ws1", title: "Done", status: "DONE", startedAt: new Date(), attendees: [] });
    const r: any = await executeGeminiTool(ctx, "cancel_meeting", { meetingId: "m7" });
    expect(r.ok).toBe(false);
    expect(mem.meetings).toHaveLength(1);
  });

  it("can only undo the same action once, and says so when there is nothing left", async () => {
    await confirmed("create_meeting", { title: "Sync", startIso: "2030-01-01T10:00:00Z" });
    expect((await confirmed("undo_last_action", {})).ok).toBe(true);
    expect((await executeGeminiTool(ctx, "undo_last_action", {}) as any).ok).toBe(false);
  });

  it("cannot undo another user's action", async () => {
    await confirmed("create_meeting", { title: "Sync", startIso: "2030-01-01T10:00:00Z" });
    const r: any = await executeGeminiTool({ ...ctx, userId: "u-other" }, "undo_last_action", {});
    expect(r.ok).toBe(false);
  });
});

describe("exceptions the agent must surface instead of booking", () => {
  const good = { title: "Sync", startIso: "2030-01-01T10:00:00Z" }; // Tue 15:30 IST, inside policy
  const created = () => cal.createCalendarEvent.mock.calls.length;

  it("rejects an email it could not have heard properly", async () => {
    const r: any = await executeGeminiTool(ctx, "create_meeting", { ...good, attendees: ["priya at acme"] });
    expect(r).toMatchObject({ ok: false, exception: "unclear_attendee" });
    expect(created()).toBe(0);
  });

  it("rejects a time in the past", async () => {
    const r: any = await executeGeminiTool(ctx, "create_meeting", { title: "Old", startIso: "2001-01-02T10:00:00Z" });
    expect(r.exception).toBe("time_in_past");
  });

  it("flags a possible duplicate, and allows it when the user insists", async () => {
    mem.meetings.push({ id: "d1", workspaceId: "ws1", title: "sync", status: "SCHEDULED", scheduledAt: new Date("2030-01-01T10:10:00Z"), attendees: [] });
    const r: any = await executeGeminiTool(ctx, "create_meeting", good);
    expect(r).toMatchObject({ exception: "possible_duplicate", existingMeetingId: "d1" });
    const again: any = await executeGeminiTool(ctx, "create_meeting", { ...good, allowDuplicate: true });
    expect(again.needsConfirmation).toBe(true);
  });

  it("reports a calendar conflict with other slots to offer, and books nothing", async () => {
    cal.checkCalendarAvailability.mockResolvedValue({ "a@example.com": [{ start: "2030-01-01T09:30:00Z", end: "2030-01-01T10:30:00Z" }] });
    cal.findCommonSlots.mockResolvedValue([{ start: "2030-01-01T11:00:00Z", end: "2030-01-01T11:30:00Z" }]);
    const r: any = await executeGeminiTool(ctx, "create_meeting", { ...good, attendees: ["a@example.com"] });
    expect(r).toMatchObject({ exception: "calendar_conflict", suggestedSlots: [{ start: "2030-01-01T11:00:00Z", end: "2030-01-01T11:30:00Z" }] });
    expect(created()).toBe(0);
  });

  it("does not treat the meeting's own old slot as a conflict when moving it", async () => {
    const orig = new Date("2030-01-01T10:00:00Z");
    mem.meetings.push({ id: "m9", workspaceId: "ws1", title: "Standup", status: "SCHEDULED", scheduledAt: orig, startedAt: orig, durationSec: 1800, calendarEventId: "ev9", attendees: [] });
    cal.checkCalendarAvailability.mockResolvedValue({ primary: [{ start: orig.toISOString(), end: "2030-01-01T10:30:00.000Z" }] });
    const r: any = await executeGeminiTool(ctx, "reschedule_meeting", { meetingId: "m9", newStartIso: "2030-01-01T10:15:00Z" });
    expect(r.needsConfirmation).toBe(true);
  });

  it("does not block when the calendar is not connected", async () => {
    cal.checkCalendarAvailability.mockRejectedValue(new Error("Google Calendar is not connected"));
    const r: any = await executeGeminiTool(ctx, "create_meeting", good);
    expect(r.needsConfirmation).toBe(true);
  });
});

describe("second-person approval for out-of-policy meetings", () => {
  const late = { title: "Launch call", startIso: "2030-01-01T17:00:00Z" }; // 22:30 IST
  const boss = { ...ctx, userId: "u-boss", userEmail: "boss@example.com" };

  it("asks for approval instead of booking, tells the admins, and reuses the open request", async () => {
    const r: any = await executeGeminiTool(ctx, "create_meeting", late);
    expect(r).toMatchObject({ needsApproval: true, status: "pending" });
    expect(r.reasons.join(" ")).toMatch(/after 19:00/);
    expect(cal.createCalendarEvent).not.toHaveBeenCalled();
    expect(mem.notified.map((n) => n.userId)).toEqual(["u-boss"]);
    const again: any = await executeGeminiTool(ctx, "create_meeting", late);
    expect(again.approvalId).toBe(r.approvalId);
    expect(mem.notified).toHaveLength(1);
  });

  it("says so when there is nobody else who could approve", async () => {
    mem.admins = ["u-me"];
    const r: any = await executeGeminiTool(ctx, "create_meeting", late);
    expect(r.exception).toBe("no_approver");
  });

  it("will not let people approve their own request, and only the requester can see its status", async () => {
    const { decideApproval } = await import("../src/lib/gemini/approvals");
    const r: any = await executeGeminiTool(ctx, "create_meeting", late);
    await expect(decideApproval("ws1", r.approvalId, "approve", "u-me")).rejects.toThrow(/second person/);
    expect(await executeGeminiTool(boss, "check_approval_status", { approvalId: r.approvalId })).toMatchObject({ ok: false });
    expect(await executeGeminiTool(ctx, "check_approval_status", { approvalId: r.approvalId })).toMatchObject({ ok: true, status: "pending" });
  });

  it("books after approval, with the usual read-back, and the approval works once", async () => {
    const { decideApproval } = await import("../src/lib/gemini/approvals");
    const r: any = await executeGeminiTool(ctx, "create_meeting", late);
    const still: any = await executeGeminiTool(ctx, "create_meeting", { ...late, approvalId: r.approvalId });
    expect(still).toMatchObject({ needsApproval: true, status: "pending" });
    await decideApproval("ws1", r.approvalId, "approve", "u-boss");
    expect(await executeGeminiTool(ctx, "check_approval_status", { approvalId: r.approvalId })).toMatchObject({ status: "approved" });

    const made = await confirmed("create_meeting", { ...late, approvalId: r.approvalId });
    expect(made).toMatchObject({ ok: true });
    expect(mem.meetings).toHaveLength(1);

    mem.meetings = []; // so the repeat is not caught as a duplicate first
    const reuse: any = await executeGeminiTool(ctx, "create_meeting", { ...late, approvalId: r.approvalId });
    expect(reuse.exception).toBe("approval_used");
  });

  it("an approval cannot be reused for different details, and a rejection stops the booking", async () => {
    const { decideApproval } = await import("../src/lib/gemini/approvals");
    const r: any = await executeGeminiTool(ctx, "create_meeting", late);
    await decideApproval("ws1", r.approvalId, "approve", "u-boss");
    const other: any = await executeGeminiTool(ctx, "create_meeting", { ...late, title: "Something else", approvalId: r.approvalId });
    expect(other.exception).toBe("approval_mismatch");

    const r2: any = await executeGeminiTool(ctx, "create_meeting", { title: "Weekend", startIso: "2030-01-05T07:00:00Z" }); // Saturday
    await decideApproval("ws1", r2.approvalId, "reject", "u-boss", "not this weekend");
    const denied: any = await executeGeminiTool(ctx, "create_meeting", { title: "Weekend", startIso: "2030-01-05T07:00:00Z", approvalId: r2.approvalId });
    expect(denied.exception).toBe("approval_rejected");
    expect(mem.meetings).toHaveLength(0);
  });
});

describe("meeting policy", () => {
  it("allows ordinary working hours and flags the rest", async () => {
    const { evaluateMeetingPolicy } = await import("../src/lib/gemini/policy");
    expect(evaluateMeetingPolicy(new Date("2030-01-01T05:00:00Z"), 60)).toEqual([]); // Tue 10:30 IST
    expect(evaluateMeetingPolicy(new Date("2030-01-01T02:00:00Z"), 30).join(" ")).toMatch(/before 9:00/); // 07:30 IST
    expect(evaluateMeetingPolicy(new Date("2030-01-05T05:00:00Z"), 30).join(" ")).toMatch(/Sat/);
    expect(evaluateMeetingPolicy(new Date("2030-01-01T05:00:00Z"), 180).join(" ")).toMatch(/120-minute/);
  });
});

describe("calendar not connected", () => {
  it("returns a spoken-friendly exception instead of throwing", async () => {
    cal.checkCalendarAvailability.mockRejectedValueOnce(new Error("Google Calendar is not connected for this workspace. Connect it in Integrations."));
    const r: any = await executeGeminiTool(ctx, "check_calendar_availability", { emails: ["a@example.com"], timeMin: "2026-12-12T09:00:00Z", timeMax: "2026-12-12T10:00:00Z" });
    expect(r.ok).toBe(false);
    expect(r.exception).toBe("calendar_not_connected");
  });
  it("still throws for unrelated errors", async () => {
    cal.checkCalendarAvailability.mockRejectedValueOnce(new Error("boom"));
    await expect(executeGeminiTool(ctx, "check_calendar_availability", { emails: [], timeMin: "2026-12-12T09:00:00Z", timeMax: "2026-12-12T10:00:00Z" })).rejects.toThrow("boom");
  });
});
