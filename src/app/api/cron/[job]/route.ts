import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { agendaSweep } from "@/lib/agenda";
import { dailyDigestSweep, reminderSweep, retentionSweep, weeklyReportSweep } from "@/lib/followup";
import { syncCalendars } from "@/lib/calendar";
import { planExpirySweep } from "@/lib/billing";
import { pollSweep } from "@/lib/integrations/poll";

const jobs = { reminders: reminderSweep, digest: dailyDigestSweep, weekly: weeklyReportSweep, retention: retentionSweep, agenda: agendaSweep, calendar: syncCalendars, poll: pollSweep, planExpiry: planExpirySweep };

/** Cron entrypoint (Vercel Cron / any scheduler). Authorization: Bearer $CRON_SECRET. */
export async function GET(req: Request, props: { params: Promise<{ job: string }> }) {
  const params = await props.params;
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new NextResponse("Unauthorized", { status: 401 });
  const job = jobs[params.job as keyof typeof jobs];
  if (!job) return new NextResponse("Unknown job", { status: 404 });
  return NextResponse.json(await job());
}
