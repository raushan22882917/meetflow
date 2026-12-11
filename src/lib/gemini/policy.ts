/** Meeting policy for voice-booked meetings. A request outside it is not refused, it needs a second person to approve. */

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

export const MEETING_POLICY = {
  timeZone: process.env.VOICE_DEFAULT_TIMEZONE || "Asia/Kolkata",
  startHour: num(process.env.MEETING_POLICY_START_HOUR, 9), // earliest start, local time
  endHour: num(process.env.MEETING_POLICY_END_HOUR, 19), // latest end, local time
  maxDurationMin: num(process.env.MEETING_POLICY_MAX_MIN, 120),
  workDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
};

function localParts(d: Date, timeZone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { weekday: p.weekday as string, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** Plain-language reasons a meeting breaks policy. Empty means it is fine to book without approval. */
export function evaluateMeetingPolicy(start: Date, durationMin: number, policy = MEETING_POLICY): string[] {
  const reasons: string[] = [];
  const s = localParts(start, policy.timeZone);
  const e = localParts(new Date(start.getTime() + durationMin * 60_000), policy.timeZone);
  if (!policy.workDays.includes(s.weekday)) reasons.push(`It is on a ${s.weekday}, which is outside working days.`);
  if (s.minutes < policy.startHour * 60) reasons.push(`It starts before ${policy.startHour}:00 local time.`);
  if (e.minutes > policy.endHour * 60 || e.minutes < s.minutes) reasons.push(`It ends after ${policy.endHour}:00 local time.`);
  if (durationMin > policy.maxDurationMin) reasons.push(`It is ${durationMin} minutes, longer than the ${policy.maxDurationMin}-minute limit.`);
  return reasons;
}
