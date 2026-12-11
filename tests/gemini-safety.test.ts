import { afterEach, describe, expect, it, vi } from "vitest";

const rows = new Map<string, any>();
vi.mock("../src/lib/db", () => ({
  db: {
    auditLog: {
      create: async ({ data }: any) => {
        if (data.id && rows.has(data.id)) throw new Error("Unique constraint failed on id");
        rows.set(data.id ?? `r${rows.size}`, data);
        return data;
      },
    },
  },
}));

const { claimConfirmation, issueConfirmationToken, verifyConfirmationToken, confirmGate } = await import("../src/lib/gemini/safety");

const ctx = { workspaceId: "ws1", userId: "u1" };
const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; rows.clear(); });

describe("durable single-use confirmation", () => {
  it("lets exactly one caller claim a token, even from another instance", async () => {
    // Two server instances each hold their own in-memory state, but share the database row.
    expect(await claimConfirmation(ctx, "sigA")).toBe(true);
    expect(await claimConfirmation(ctx, "sigA")).toBe(false);
    expect(await claimConfirmation(ctx, "sigB")).toBe(true);
  });

  it("blocks a replay of a valid token once another instance has claimed it", async () => {
    process.env.NEXTAUTH_SECRET = "s3cret";
    const args = { title: "Replay" };
    const token = issueConfirmationToken(ctx, "create_meeting", args);
    const sig = token.split(".")[1];
    await claimConfirmation(ctx, sig); // another instance already used it
    const r: any = await confirmGate(ctx, "create_meeting", { ...args, confirmed: true, confirmationToken: token }, "summary");
    expect(r).not.toBeNull();
    expect(r.blocked).toMatch(/already used/);
  });

  it("allows a fresh valid token once", async () => {
    process.env.NEXTAUTH_SECRET = "s3cret";
    const args = { title: "Fresh" };
    const token = issueConfirmationToken(ctx, "create_meeting", args);
    expect(await confirmGate(ctx, "create_meeting", { ...args, confirmed: true, confirmationToken: token }, "summary")).toBeNull();
    const again: any = await confirmGate(ctx, "create_meeting", { ...args, confirmed: true, confirmationToken: token }, "summary");
    expect(again.blocked).toBeTruthy();
  });
});

describe("signing secret", () => {
  it("refuses to run in production without a secret", () => {
    delete process.env.NEXTAUTH_SECRET;
    delete process.env.ENCRYPTION_KEY;
    vi.stubEnv("NODE_ENV", "production");
    expect(() => issueConfirmationToken(ctx, "t", {})).toThrow(/NEXTAUTH_SECRET/);
    vi.unstubAllEnvs();
  });

  it("rejects a token signed with a different secret", () => {
    process.env.NEXTAUTH_SECRET = "one";
    const token = issueConfirmationToken(ctx, "t", { a: 1 });
    process.env.NEXTAUTH_SECRET = "two";
    expect(verifyConfirmationToken(ctx, "t", { a: 1, confirmationToken: token }).ok).toBe(false);
  });
});
