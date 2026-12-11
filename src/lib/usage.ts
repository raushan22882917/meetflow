import { db } from "./db";
import { PLANS, effectiveSeats, type PlanKey } from "./plans";
import { HttpError } from "./rbac";

/** Limits reset on the 1st of each month (UTC). */
export const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** Minutes of recorded meetings this month. Failed recordings (no transcript) don't count. */
export async function recordingMinutesUsed(workspaceId: string) {
  const r = await db.meeting.aggregate({ where: { workspaceId, createdAt: { gte: monthStart() }, status: { not: "FAILED" } }, _sum: { durationSec: true } });
  return Math.ceil((r._sum.durationSec ?? 0) / 60);
}

/** Questions asked in Ask and Digest this month (shared across the whole workspace). */
export const aiQuestionsUsed = (workspaceId: string) =>
  db.auditLog.count({ where: { workspaceId, action: { in: ["ask.asked", "digest.built"] }, createdAt: { gte: monthStart() } } });

/** Members plus invitations that have not been accepted yet. */
export async function seatsUsed(workspaceId: string) {
  const [m, i] = await Promise.all([db.membership.count({ where: { workspaceId } }), db.invite.count({ where: { workspaceId } })]);
  return m + i;
}

const hours = (min: number) => (min % 60 === 0 ? `${min / 60} hour${min === 60 ? "" : "s"}` : `${min} minutes`);

export async function assertRecordingQuota(workspaceId: string, plan: PlanKey) {
  const limit = PLANS[plan].recordingMinutes;
  const used = await recordingMinutesUsed(workspaceId);
  if (used >= limit) throw new HttpError(402, `The ${PLANS[plan].name} plan includes ${hours(limit)} of recording a month and you've used it. Upgrade for more.`);
}

export async function assertAiQuota(workspaceId: string, plan: PlanKey) {
  const limit = PLANS[plan].aiQuestions;
  if ((await aiQuestionsUsed(workspaceId)) >= limit) throw new HttpError(402, `You've used all ${limit} AI questions on the ${PLANS[plan].name} plan this month. They reset on the 1st, or upgrade for more.`);
}

export async function assertSeatAvailable(workspaceId: string, plan: PlanKey) {
  const limit = effectiveSeats(plan);
  if ((await seatsUsed(workspaceId)) >= limit) throw new HttpError(402, `The ${PLANS[plan].name} plan includes ${limit} user${limit === 1 ? "" : "s"}. Upgrade to add more teammates.`);
}

/** Minutes the bot may still record this month (capped at 3 hours per meeting). 0 means the allowance is used up. */
export async function botMinutesAllowed(workspaceId: string, plan: PlanKey) {
  return Math.max(0, Math.min(180, PLANS[plan].recordingMinutes - (await recordingMinutesUsed(workspaceId))));
}
