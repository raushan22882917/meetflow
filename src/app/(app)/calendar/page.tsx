import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { workerOnline, botProvider } from "@/lib/bot";
import { dayIn, fmtTime as fmtT, fmtWeekdayTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { IntegrationIcon } from "@/components/integration-icons";
import { BotToggle } from "../meetings/bot-toggle";
import { SyncButton } from "./sync-button";
import { AddMeetingButton, AddMeetingDrawer, AddOnDay } from "./add-meeting";
import { CalendarDays as HeaderIcon } from "lucide-react";

const tone = { SCHEDULED: "gray", RECORDING: "blue", PROCESSING: "amber", REVIEW: "violet", DONE: "green", FAILED: "red" } as const;

/** What the bot will do for this meeting, in plain words. */
function botState(m: { status: keyof typeof tone; botEnabled: boolean; scheduledAt: Date | null }, ready: boolean, tz: string) {
  if (m.status === "RECORDING") return { text: "Bot in the call", tone: "blue" as const };
  if (m.status === "PROCESSING") return { text: "Transcribing", tone: "amber" as const };
  if (m.status === "FAILED") return { text: "Failed", tone: "red" as const };
  if (m.status === "DONE" || m.status === "REVIEW") return { text: "Transcript ready", tone: "green" as const };
  if (!m.botEnabled) return { text: "Bot off", tone: "gray" as const };
  return ready ? { text: m.scheduledAt ? `Bot joins ${fmtT(m.scheduledAt, tz)}` : "Bot joins soon", tone: "green" as const } : { text: "Waiting for bot worker", tone: "amber" as const };
}

export default async function CalendarPage(props: { searchParams: Promise<{ m?: string; add?: string }> }) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  const tz = await viewerTz(ctx.user.timezone);
  const now = new Date();
  const today = dayIn(now, tz);
  const [y, mo] = /^\d{4}-\d{2}$/.test(searchParams.m ?? "") ? searchParams.m!.split("-").map(Number) : [today.y, today.m];
  const first = new Date(Date.UTC(y, mo - 1, 1) - 86400_000);
  const last = new Date(Date.UTC(y, mo, 1) + 86400_000);
  const prev = new Date(Date.UTC(y, mo - 2, 1)), next = new Date(Date.UTC(y, mo, 1));
  const key = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

  const [cal, meetings, upcoming] = await Promise.all([
    db.integration.findMany({ where: { workspaceId: ws, kind: "CALENDAR" }, select: { provider: true } }),
    db.meeting.findMany({ where: { workspaceId: ws, OR: [{ scheduledAt: { gte: first, lt: last } }, { scheduledAt: null, startedAt: { gte: first, lt: last } }] }, orderBy: { startedAt: "asc" }, include: { _count: { select: { tasks: true } } } }),
    db.meeting.findMany({ where: { workspaceId: ws, status: { in: ["SCHEDULED", "RECORDING"] }, scheduledAt: { gte: new Date(now.getTime() - 3600_000), lte: new Date(now.getTime() + 7 * 86400_000) } }, orderBy: { scheduledAt: "asc" }, take: 30 }),
  ]);
  const connected = cal.length > 0;
  const ready = !!botProvider() && (botProvider() !== "self" || workerOnline());
  const canEdit = hasRole(ctx.role, "MEMBER");

  const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7; // Monday-first grid
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => (i < lead || i >= lead + days ? null : i - lead + 1));
  const byDay = new Map<number, typeof meetings>();
  for (const m of meetings) { const p = dayIn(m.scheduledAt ?? m.startedAt, tz); if (p.y === y && p.m === mo) byDay.set(p.d, [...(byDay.get(p.d) ?? []), m]); }

  return (
    <>
      {canEdit && <AddMeetingDrawer initialTab={(["schedule", "join", "past"] as const).find((t) => t === searchParams.add)} />}
      <PageHeader icon={HeaderIcon} eyebrow="Meetings" title="Calendar" sub="Every meeting, and what the bot will do for it.">
        {connected && canEdit && <SyncButton url="/api/calendar/sync" />}
        {canEdit && <AddMeetingButton />}
      </PageHeader>

      {!connected ? (
        <Card><CardBody className="flex flex-col items-center gap-3 py-12 text-center">
          <IntegrationIcon provider="google-calendar" size={48} />
          <h2 className="font-medium">Connect your calendar</h2>
          <p className="max-w-md text-sm text-muted-foreground">Your meetings with a Meet, Zoom or Teams link show up here automatically. The bot prepares itself and joins each one on time.</p>
          <Link href="/integrations" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Connect Google Calendar</Link>
        </CardBody></Card>
      ) : (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><IntegrationIcon provider="google-calendar" size={20} className="rounded-md" />Google Calendar connected</span>
          <span>Times in {tz.replace("_", " ")}</span>
          <Badge tone={ready ? "green" : "amber"}>{ready ? "Bot ready" : botProvider() ? "Bot worker offline" : "Bot not configured"}</Badge>
          <Link href="/settings" className="underline underline-offset-4">Auto-join settings</Link>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</CardTitle>
            <span className="flex gap-3 text-xs"><Link className="hover:underline" href={`/calendar?m=${key(prev)}`}>← Prev</Link><Link className="hover:underline" href="/calendar">Today</Link><Link className="hover:underline" href={`/calendar?m=${key(next)}`}>Next →</Link></span>
          </CardHeader>
          <div className="grid grid-cols-7 border-b border-border text-center text-[11px] text-muted-foreground">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1.5">{d}</div>)}</div>
          <div className="grid grid-cols-7">
            {cells.map((d, i) => {
              const isToday = d !== null && y === today.y && mo === today.m && d === today.d;
              return (
                <div key={i} className={`group relative min-h-[84px] border-b border-r border-border p-1 text-xs ${d === null ? "bg-muted/20" : ""}`}>
                  {d !== null && canEdit && <AddOnDay date={`${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`} />}
                  {d !== null && <div className={`mb-1 grid h-5 w-5 place-items-center rounded-full ${isToday ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{d}</div>}
                  <div className="space-y-0.5">
                    {(d ? byDay.get(d) ?? [] : []).slice(0, 3).map((m) => (
                      <Link key={m.id} href={`/meetings/${m.id}`} title={m.title} className={`block truncate rounded px-1 py-0.5 ${m.botEnabled || m.status !== "SCHEDULED" ? "bg-emerald-400/15 text-emerald-300" : "bg-muted text-muted-foreground"}`}>
                        {fmtT(m.scheduledAt ?? m.startedAt, tz)} {m.title}
                      </Link>
                    ))}
                    {(d ? byDay.get(d)?.length ?? 0 : 0) > 3 && <div className="px-1 text-muted-foreground">+{(byDay.get(d!)?.length ?? 0) - 3} more</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex gap-4 p-3 text-[11px] text-muted-foreground"><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-400/60" />Bot joins</span><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-muted-foreground/40" />Bot off</span></div>
        </Card>

        <Card>
          <CardHeader><CardTitle>Next 7 days</CardTitle></CardHeader>
          <div className="divide-y divide-border">
            {upcoming.map((m) => {
              const st = botState(m, ready, tz);
              return (
                <div key={m.id} className="space-y-1.5 p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/meetings/${m.id}`} className="font-medium hover:underline">{m.title}</Link>
                    {m.status === "SCHEDULED" && <BotToggle id={m.id} enabled={m.botEnabled} disabled={!canEdit || !m.meetingUrl} />}
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{m.scheduledAt && fmtWeekdayTime(m.scheduledAt, tz)}{!m.meetingUrl && " · no video link"}</span>
                    <Badge tone={st.tone}>{st.text}</Badge>
                  </div>
                </div>
              );
            })}
            {!upcoming.length && <p className="p-4 text-sm text-muted-foreground">{connected ? "Nothing in the next 7 days with a video link." : "Connect a calendar to see upcoming meetings."}</p>}
          </div>
        </Card>
      </div>
    </>
  );
}
