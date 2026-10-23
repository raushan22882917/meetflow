/**
 * In-process scheduler for hosts without a cron service (Railway, Render, a VM). Enable with ENABLE_INTERNAL_CRON=true
 * on exactly ONE instance. All sweeps are idempotent, so an accidental overlap is harmless. On Vercel use vercel.json
 * crons; with Inngest use its cron functions instead.
 */
export async function startScheduler() {
  if (process.env.ENABLE_INTERNAL_CRON !== "true") return;
  const [{ planExpirySweep }, { reminderSweep, dailyDigestSweep, weeklyReportSweep, retentionSweep }, { agendaSweep }, { syncCalendars }, { pollSweep }] = await Promise.all([
    import("@/lib/billing"), import("@/lib/followup"), import("@/lib/agenda"), import("@/lib/calendar"), import("@/lib/integrations/poll"),
  ]);
  const every = (name: string, minutes: number, run: () => Promise<unknown>) => {
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try { await run(); } catch (e) { console.error(`[cron:${name}]`, (e as Error).message); } finally { busy = false; }
    };
    setTimeout(tick, 30_000 + Math.random() * 10_000); // first run shortly after boot
    setInterval(tick, minutes * 60_000).unref?.();
  };
  every("reminders", 15, () => reminderSweep());
  every("digest", 30, () => dailyDigestSweep());
  every("agenda", 15, () => agendaSweep());
  every("calendar", 5, () => syncCalendars());
  every("poll", 60, () => pollSweep());
  every("weekly", 60, () => weeklyReportSweep()); // internally limited to Mondays, once per week
  every("retention", 360, () => retentionSweep());
  every("plan-expiry", 60, () => planExpirySweep());
  console.log("[cron] internal scheduler started");
}
