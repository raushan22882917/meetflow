import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => ({ list: [] as any[] }));
vi.mock("../src/lib/db", () => ({
  db: { memberCalendar: { findMany: vi.fn(async () => rows.list), update: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() } },
}));
vi.mock("../src/lib/crypto", () => ({ encryptJson: (x: unknown) => JSON.stringify(x), decryptJson: (s: string) => JSON.parse(s) }));

import { calendarCoverage, memberBusy } from "../src/lib/member-calendar";

const row = (id: string, email: string, token: string) => ({ id, email, user: { email }, tokensEnc: JSON.stringify({ accessToken: token, refreshToken: "r", expiresAt: Date.now() + 3_600_000 }) });

describe("member calendars", () => {
  beforeEach(() => { rows.list = [row("1", "asha@example.com", "tok-asha"), row("2", "ravi@example.com", "tok-ravi")]; process.env.GOOGLE_CLIENT_ID = "c"; process.env.GOOGLE_CLIENT_SECRET = "s"; });

  it("reports who has and has not connected, ignoring case", async () => {
    const c = await calendarCoverage("ws1", ["Asha@Example.com", "ravi@example.com", "meera@example.com"]);
    expect(c.connected.sort()).toEqual(["asha@example.com", "ravi@example.com"]);
    expect(c.notConnected).toEqual(["meera@example.com"]);
  });

  it("reads each person's busy time with that person's own token", async () => {
    const seen: string[] = [];
    const f = vi.fn(async (_u: string, init: any) => {
      seen.push(init.headers.Authorization);
      const tok = init.headers.Authorization.replace("Bearer ", "");
      const busy = tok === "tok-asha" ? [{ start: "2030-01-01T10:00:00Z", end: "2030-01-01T11:00:00Z" }] : [];
      return new Response(JSON.stringify({ calendars: { primary: { busy } } }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const out = await memberBusy("ws1", ["asha@example.com", "ravi@example.com", "meera@example.com"], new Date("2030-01-01T09:00:00Z"), new Date("2030-01-01T18:00:00Z"), f);
    expect(Object.keys(out).sort()).toEqual(["asha@example.com", "ravi@example.com"]);
    expect(out["asha@example.com"]).toHaveLength(1);
    expect(out["ravi@example.com"]).toEqual([]);
    expect(seen.sort()).toEqual(["Bearer tok-asha", "Bearer tok-ravi"]);
  });

  it("skips someone whose lookup fails instead of failing everyone", async () => {
    const f = vi.fn(async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const out = await memberBusy("ws1", ["asha@example.com"], new Date(), new Date(Date.now() + 3_600_000), f);
    expect(out).toEqual({});
  });
});
