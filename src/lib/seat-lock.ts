import { PLANS, launchUnlimited, type PlanKey } from "./plans";

type Member = { userId: string; role: string; createdAt: Date };

/**
 * Who loses access when a workspace has more people than its plan includes. Admins keep their seats first,
 * then the longest-standing members. Nothing is deleted: upgrading restores everyone straight away.
 * Only applies to the Free plan once the launch promotion is over; paid plans already stop at their seat limit.
 */
export function lockedUserIds(plan: PlanKey, members: Member[], now: Date = new Date()): Set<string> {
  if (plan !== "FREE" || launchUnlimited(now)) return new Set();
  const seats = PLANS.FREE.seats;
  const ranked = [...members].sort((a, b) => (a.role === "ADMIN" ? 0 : 1) - (b.role === "ADMIN" ? 0 : 1) || a.createdAt.getTime() - b.createdAt.getTime());
  return new Set(ranked.slice(seats).map((m) => m.userId));
}
