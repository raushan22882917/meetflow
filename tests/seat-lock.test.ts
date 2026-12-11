import { describe, expect, it } from "vitest";
import { lockedUserIds } from "../src/lib/seat-lock";

const d = (s: string) => new Date(s);
const team = [
  { userId: "late-member", role: "MEMBER", createdAt: d("2026-12-05") },
  { userId: "owner", role: "ADMIN", createdAt: d("2026-11-01") },
  { userId: "early-member", role: "MEMBER", createdAt: d("2026-11-10") },
];
const during = d("2026-12-20");
const after = d("2027-01-10");

describe("seat lock", () => {
  it("locks nobody while the launch promotion is on", () => {
    expect(lockedUserIds("FREE", team, during).size).toBe(0);
  });

  it("after it ends, keeps the admin and locks everyone else on Free", () => {
    const locked = lockedUserIds("FREE", team, after);
    expect(locked.has("owner")).toBe(false);
    expect([...locked].sort()).toEqual(["early-member", "late-member"]);
  });

  it("keeps an admin's seat even when a member joined earlier", () => {
    const t = [{ userId: "m", role: "MEMBER", createdAt: d("2026-01-01") }, { userId: "a", role: "ADMIN", createdAt: d("2026-06-01") }];
    expect([...lockedUserIds("FREE", t, after)]).toEqual(["m"]);
  });

  it("never locks anyone on a paid plan, and a solo Free user is fine", () => {
    expect(lockedUserIds("PRO", team, after).size).toBe(0);
    expect(lockedUserIds("BUSINESS", team, after).size).toBe(0);
    expect(lockedUserIds("FREE", [team[1]], after).size).toBe(0);
  });
});
