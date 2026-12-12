import { chromium } from "playwright-core";
import { mkdir, rm, readdir, stat } from "node:fs/promises";
import { claim, complete, reportNote, shouldStop, type Job } from "./api.js";
import { detectPlatform, humanLetBotIn, peopleLeaveReason } from "./platform.js";
import { ChatAnswerer } from "./chatbot.js";
import { installSpeech, sayInMeet, speechEnabled } from "./speech.js";
import { chatResult, joinResult, muteMic, hasEnded, join, JoinError, leave, participantCount, peopleState } from "./join.js";
import { Recorder, SilenceMonitor } from "./record.js";
import { transcribe } from "./transcribe.js";

const POLL_MS = Number(process.env.POLL_SECONDS ?? 5) * 1000;
const ADMIT_MS = Number(process.env.ADMIT_TIMEOUT_MINUTES ?? 10) * 60_000;
const DIR = process.env.WORK_DIR ?? "/tmp/actionflow-bot";
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const SILENCE_MS = Number(process.env.SILENCE_MINUTES ?? 5) * 60_000;
// Leave when nobody else is in the call for this long (default 1 minute).
const ALONE_MS = Number(process.env.ALONE_SECONDS ?? 60) * 1000;
let shuttingDown = false; // SIGTERM: finish the current recording gracefully instead of losing it
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runJob(job: Job) {
  const platform = detectPlatform(job.url);
  if (!platform) return complete(job.meetingId, { error: "Unsupported meeting link (Zoom, Google Meet or Teams only)." });
  await mkdir(DIR, { recursive: true });
  const file = `${DIR}/${job.meetingId}.mp3`;
  chatResult.posted = false; chatResult.reason = undefined; joinResult.admittedAfterMs = 0;
  const rec = new Recorder(file);
  const quiet = new SilenceMonitor();
  log(`[${job.meetingId}] joining ${platform}: ${job.title}`);

  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: false, // real (Xvfb) display: far fewer bot checks and audio output works
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...(process.env.BOT_SILENCE_WAV ? [`--use-file-for-fake-audio-capture=${process.env.BOT_SILENCE_WAV}`] : []), ...(process.env.BOT_TILE_Y4M ? [`--use-file-for-fake-video-capture=${process.env.BOT_TILE_Y4M}`] : []), "--autoplay-policy=no-user-gesture-required", "--disable-blink-features=AutomationControlled", "--window-size=1280,800"],
  });
  let started = false;
  let nobodyCame = false;
  try {
    // Optional signed-in Google account for the bot (Meet blocks most anonymous guests from cloud IPs). See README.
    const state = job.googleState ?? (process.env.GOOGLE_STORAGE_STATE_B64 ? JSON.parse(Buffer.from(process.env.GOOGLE_STORAGE_STATE_B64, "base64").toString("utf8")) : undefined);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["microphone", "camera"], locale: "en-US", storageState: state, userAgent: process.env.BOT_USER_AGENT });
    const canSpeak = speechEnabled() && platform === "meet"; // spoken replies work in Google Meet only
    if (canSpeak) await installSpeech(ctx);
    const page = await ctx.newPage();
    try {
      await join(page, platform, { url: job.url, name: job.botName, consent: job.consentMessage, admitTimeoutMs: ADMIT_MS, signedIn: !!state });
    } catch (e) {
      await page.screenshot({ path: `${DIR}/fail-${job.meetingId}.png` }).catch(() => {});
      throw e;
    }
    if (!chatResult.posted) await reportNote(job.meetingId, `The bot could not post its recording notice because ${chatResult.reason ?? "the chat was not available"}.`);
    rec.start();
    quiet.start();
    started = true;
    log(`[${job.meetingId}] in meeting, recording`);
    if (canSpeak) await sayInMeet(page, job.meetingId, "Hello, I am MeetFlow Bot. I am recording this meeting to take notes. Type at meetflow in the chat to ask me a question.", log);

    const deadline = Date.now() + job.maxMinutes * 60_000;
    // The bot may arrive before anyone else (people are busy, or it was invited and let in automatically). It keeps waiting for them,
    // up to waitMinutes, and only applies the "everyone left" rule once somebody has actually been in the call.
    const waitMs = (job.waitMinutes ?? Number(process.env.WAIT_FOR_PEOPLE_MINUTES ?? 20)) * 60_000;
    const joinedAt = Date.now();
    // Always watching the chat: the host can switch replies on or off from the meeting page at any time, and the app decides per question.
    const answerer = new ChatAnswerer(platform, page, job.meetingId, job.consentMessage, log, canSpeak ? (a) => sayInMeet(page, job.meetingId, a.slice(0, 400), log).then(() => {}) : undefined);
    let goneChecks = 0, aloneSince = 0, lastPing = 0, lastLog = 0, lastMuteCheck = 0, othersSeen = humanLetBotIn(joinResult.admittedAfterMs), reason = "time limit";
    while (Date.now() < deadline) {
      await sleep(5000);
      if (shuttingDown) { reason = "worker shutting down"; break; }
      goneChecks = (await hasEnded(platform, page).catch(() => true)) ? goneChecks + 1 : 0;
      if (goneChecks >= 2) { reason = "meeting ended"; break; }
      const state = await peopleState(platform, page);
      if (state === "others") { othersSeen = true; aloneSince = 0; }
      const waiting = state === "alone" && !othersSeen; // nobody has come yet: wait, don't give up
      // A quiet stretch with people still on the call (screen share, reading a doc) is not the end: only leave on silence when nobody is visible.
      if (!waiting && state !== "others" && quiet.silentForMs() > SILENCE_MS) { reason = `silent for ${Math.round(SILENCE_MS / 60000)} min`; break; }
      if (!waiting) await answerer.tick().catch((e) => log("chat answer error:", (e as Error).message));
      if (platform === "meet" && Date.now() - lastMuteCheck > 60_000) { lastMuteCheck = Date.now(); await muteMic(page).catch(() => false); }
      if (Date.now() - lastLog > 30_000) { lastLog = Date.now(); log(`[${job.meetingId}] participants=${await participantCount(platform, page).catch(() => "?")} ${waiting ? "(waiting for people)" : ""}`); }
      if (state === "alone") aloneSince ||= Date.now(); else aloneSince = 0;
      const why = peopleLeaveReason({ state, othersSeen, aloneForMs: aloneSince ? Date.now() - aloneSince : 0, waitedMs: Date.now() - joinedAt, aloneMs: ALONE_MS, waitMs });
      if (why === "everyone-left") { reason = `everyone left, alone for ${Math.round(ALONE_MS / 1000)}s`; break; }
      if (why === "nobody-joined") { reason = "nobody joined"; nobodyCame = true; break; }
      if (Date.now() - lastPing > 10_000) { lastPing = Date.now(); if (await shouldStop(job.meetingId)) { reason = "stop requested"; break; } }
    }
    log(`[${job.meetingId}] leaving: ${reason}`);
    await leave(page, platform);
  } catch (e) {
    quiet.stop();
    await rec.stop();
    await browser.close().catch(() => {});
    const msg = e instanceof JoinError ? e.message : `Bot error: ${(e as Error).message}`;
    log(`[${job.meetingId}] failed: ${msg}`);
    await complete(job.meetingId, { error: msg });
    await rm(file, { force: true });
    return;
  }
  quiet.stop();
  await rec.stop();
  await browser.close().catch(() => {});
  let keep = false;
  try {
    if (nobodyCame) { await complete(job.meetingId, { error: `Nobody joined during the ${Math.round((job.waitMinutes ?? 20))} minutes the bot waited, so nothing was recorded.` }); return; }
    const segments = started ? await transcribe(file) : [];
    log(`[${job.meetingId}] transcribed ${segments.length} segments`);
    await complete(job.meetingId, segments.length ? { segments } : { error: "The bot recorded no speech." });
  } catch (e) {
    // Don't throw the recording away: keep it on the worker volume so it can be transcribed again by hand.
    keep = true;
    log(`[${job.meetingId}] transcription failed, audio kept at ${file}: ${(e as Error).message}`);
    await complete(job.meetingId, { error: `Transcription failed, please try again later: ${(e as Error).message}`.slice(0, 480) }).catch((x) => log("complete failed:", (x as Error).message));
  } finally {
    if (!process.env.KEEP_AUDIO && !keep) await rm(file, { force: true }); // don't retain recordings
  }
}

async function main() {
  if (!process.env.WORKER_SECRET) throw new Error("WORKER_SECRET is required (same value as the app)");
  // Recordings kept after a failed transcription are only worth holding for a week.
  await readdir(DIR).then((fs) => Promise.all(fs.filter((f) => f.endsWith(".mp3")).map(async (f) => { if (Date.now() - (await stat(`${DIR}/${f}`)).mtimeMs > 7 * 86400_000) await rm(`${DIR}/${f}`, { force: true }); }))).catch(() => {});
  log(`worker up; polling ${process.env.ACTIONFLOW_URL ?? "http://localhost:3000"} every ${POLL_MS / 1000}s`);
  let stop = false;
  const halt = () => { stop = true; shuttingDown = true; };
  process.on("SIGTERM", halt);
  process.on("SIGINT", halt);
  while (!stop) {
    try {
      const job = await claim();
      if (job) await runJob(job);
      else await sleep(POLL_MS);
    } catch (e) {
      log("loop error:", (e as Error).message);
      await sleep(POLL_MS * 2);
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
