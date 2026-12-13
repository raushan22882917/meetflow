import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { mkdir, rm, readdir, stat } from "node:fs/promises";
import { claim, complete, reportNote, shouldStop, type Job, type Segment } from "./api.js";
import { detectPlatform, humanLetBotIn, peopleLeaveReason } from "./platform.js";
import { ChatAnswerer } from "./chatbot.js";
import { installSpeech, sayInMeet, speechEnabled } from "./speech.js";
import { Listener } from "./listen.js";
import { LiveBot } from "./live.js";
import { consentPromise, joinMarks, chatResult, joinResult, postChat, setHand, muteMic, hasEnded, join, JoinError, leave, participantCount, peopleState } from "./join.js";
import { Recorder, SilenceMonitor } from "./record.js";
import { transcribe } from "./transcribe.js";
import { Convo, buildTranscript, shift } from "./convo.js";

const POLL_MS = Number(process.env.POLL_SECONDS ?? 5) * 1000;
const ADMIT_MS = Number(process.env.ADMIT_TIMEOUT_MINUTES ?? 10) * 60_000;
const DIR = process.env.WORK_DIR ?? "/tmp/actionflow-bot";
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const SILENCE_MS = Number(process.env.SILENCE_MINUTES ?? 5) * 60_000;
// Leave when nobody else is in the call for this long (default 1 minute).
const ALONE_MS = Number(process.env.ALONE_SECONDS ?? 60) * 1000;
let shuttingDown = false; // SIGTERM: finish the current recording gracefully instead of losing it
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));


const BROWSER_ARGS = ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...(process.env.BOT_SILENCE_WAV ? [`--use-file-for-fake-audio-capture=${process.env.BOT_SILENCE_WAV}`] : []), ...(process.env.BOT_TILE_Y4M ? [`--use-file-for-fake-video-capture=${process.env.BOT_TILE_Y4M}`] : []), "--autoplay-policy=no-user-gesture-required", "--disable-blink-features=AutomationControlled", "--window-size=1280,800"];
const launchBrowser = () => chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: false, args: BROWSER_ARGS }); // real (Xvfb) display: far fewer bot checks and audio output works
async function makeContext(browser: Browser, state: unknown, canSpeak: boolean) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["microphone", "camera"], locale: "en-US", storageState: state as never, userAgent: process.env.BOT_USER_AGENT });
  // tsx/esbuild wraps named functions in a __name() helper that does not exist inside the page: define it so page.evaluate scripts (chat reading) run.
  await ctx.addInitScript("window.__name = window.__name || ((f) => f);");
  if (canSpeak) await installSpeech(ctx);
  return ctx;
}
const envState = () => (process.env.GOOGLE_STORAGE_STATE_B64 ? JSON.parse(Buffer.from(process.env.GOOGLE_STORAGE_STATE_B64, "base64").toString("utf8")) : undefined);

/** A browser kept ready for the next Google Meet job (BOT_WARM=1): launched, signed in and with Meet's scripts already loaded. Renewed every 10 minutes. */
type Warm = { browser: Browser; ctx: BrowserContext; page: Page; at: number };
let warm: Warm | null = null, warming = false;
async function warmUp() {
  if (process.env.BOT_WARM !== "1" || warm || warming || shuttingDown) return;
  warming = true;
  try {
    const browser = await launchBrowser();
    try {
      const ctx = await makeContext(browser, envState(), speechEnabled());
      const page = await ctx.newPage();
      await page.goto("https://meet.google.com/landing", { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {});
      warm = { browser, ctx, page, at: Date.now() };
    } catch (e) { await browser.close().catch(() => {}); throw e; }
  } catch (e) { log("warm-up failed:", (e as Error).message); } finally { warming = false; }
}
function takeWarm(): Warm | null { const w = warm; warm = null; return w && Date.now() - w.at < 15 * 60_000 ? w : (void w?.browser.close().catch(() => {}), null); }

async function runJob(job: Job) {
  const platform = detectPlatform(job.url);
  if (!platform) return complete(job.meetingId, { error: "Unsupported meeting link (Zoom, Google Meet or Teams only)." });
  await mkdir(DIR, { recursive: true });
  const file = `${DIR}/${job.meetingId}.mp3`;
  chatResult.posted = false; chatResult.reason = undefined; joinResult.admittedAfterMs = 0;
  const rec = new Recorder(file);
  const quiet = new SilenceMonitor();
  log(`[${job.meetingId}] joining ${platform}: ${job.title}`);

  const warmed = platform === "meet" && !job.googleState ? takeWarm() : null; // a browser started while idle: saves a few seconds of start-up
  const browser = warmed?.browser ?? await launchBrowser();
  let started = false;
  let convo = new Convo();
  let listener: Listener | null = null;
  let liveBot: LiveBot | null = null;
  let nobodyCame = false;
  try {
    // Optional signed-in Google account for the bot (Meet blocks most anonymous guests from cloud IPs). See README.
    const state = job.googleState ?? (process.env.GOOGLE_STORAGE_STATE_B64 ? JSON.parse(Buffer.from(process.env.GOOGLE_STORAGE_STATE_B64, "base64").toString("utf8")) : undefined);
    const canSpeak = speechEnabled() && platform === "meet"; // spoken replies work in Google Meet only
    const ctx = warmed?.ctx ?? await makeContext(browser, state, canSpeak);
    const page = warmed?.page ?? await ctx.newPage();
    try {
      await join(page, platform, { url: job.url, name: job.botName, consent: job.consentMessage, admitTimeoutMs: ADMIT_MS, signedIn: !!state });
    } catch (e) {
      await page.screenshot({ path: `${DIR}/fail-${job.meetingId}.png` }).catch(() => {});
      throw e;
    }
    log(`[${job.meetingId}] join timing: ${joinMarks.map(([l, ms]) => `${l} ${(ms / 1000).toFixed(1)}s`).join(", ")}`);
    if (!chatResult.posted && platform !== "meet") await reportNote(job.meetingId, `The bot could not post its recording notice because ${chatResult.reason ?? "the chat was not available"}.`);
    rec.start();
    convo = new Convo(); // the bot conversation shares the recording's clock
    quiet.start();
    started = true;
    log(`[${job.meetingId}] in meeting, recording`);
    if (canSpeak && process.env.BOT_INTRO === "1") await sayInMeet(page, job.meetingId, "Hello, I am Mishka, the MeetFlow notetaker. I am recording this meeting to take notes. Say Mishka, then your question, or type it in the chat.", log);

    // Live listening (Meet + spoken replies on): hear people talk, and answer when someone says "MeetFlow, ...".
    // Preferred: a continuous Gemini Live voice session (replies start about a second after the question). Falls back to clip-by-clip listening.
    if (canSpeak && process.env.BOT_LIVE === "1") {
      try {
        liveBot = new LiveBot(page, job.meetingId, log, { chat: (t) => postChat(platform, page, t), hand: (up) => setHand(page, up), ready: consentPromise });
        await liveBot.start();
        log(`[${job.meetingId}] live voice on`);
      } catch (e) { log(`[${job.meetingId}] live voice failed, using clip listening instead: ${(e as Error).message}`); await liveBot?.stop().catch(() => {}); liveBot = null; }
    }
    if (liveBot) for (const wait of [0, 2500, 6000]) setTimeout(() => void participantCount(platform, page).then((n) => { if (typeof n === "number") liveBot?.setPeople(n); }).catch(() => {}), wait); // know early if it is one-to-one
    await consentPromise;
    if (platform === "meet" && !chatResult.posted) await reportNote(job.meetingId, `The bot could not post its recording notice because ${chatResult.reason ?? "the chat was not available"}.`);
    const listenOn = canSpeak && process.env.BOT_LISTEN === "1" && !liveBot;
    const speakLine = async (t: string) => { if (listener) listener.muted = true; convo.line("Mishka", t); try { await sayInMeet(page, job.meetingId, t.slice(0, 400), log); } finally { await sleep(1500); if (listener) listener.muted = false; } };
    listener = listenOn ? new Listener(`${DIR}/listen-${job.meetingId}`, job.meetingId, log, async (answer, _heard, kind) => {
      if (kind === "asked") { // someone asked Mishka directly: answer at once, in chat and aloud
        await postChat(platform, page, answer.slice(0, 600)).catch(() => false);
        await speakLine(answer);
        return;
      }
      // People are stuck and nobody asked: raise a hand and ask first, speak only if someone says yes.
      await setHand(page, true);
      await postChat(platform, page, "Mishka: it sounds like you are stuck on that. I have an answer from the shared notes. May I speak? Say yes or go ahead.").catch(() => false);
      log(`[${job.meetingId}] hand raised, asking permission to speak`);
      const reply = await listener!.waitForReply(Number(process.env.BOT_PERMISSION_SECONDS ?? 15) * 1000);
      await setHand(page, false);
      if (reply === "yes") { log(`[${job.meetingId}] permission given, speaking`); await postChat(platform, page, answer.slice(0, 600)).catch(() => false); await speakLine(answer); }
      else { log(`[${job.meetingId}] permission ${reply}, answer posted in chat only`); await postChat(platform, page, `${answer.slice(0, 560)} (posted here since nobody said to speak)`).catch(() => false); }
    }) : null;
    if (listener) { await listener.start(); log(`[${job.meetingId}] listening for spoken questions`); }

    const deadline = Date.now() + job.maxMinutes * 60_000;
    // The bot may arrive before anyone else (people are busy, or it was invited and let in automatically). It keeps waiting for them,
    // up to waitMinutes, and only applies the "everyone left" rule once somebody has actually been in the call.
    const waitMs = (job.waitMinutes ?? Number(process.env.WAIT_FOR_PEOPLE_MINUTES ?? 20)) * 60_000;
    const joinedAt = Date.now();
    // Always watching the chat: the host can switch replies on or off from the meeting page at any time, and the app decides per question.
    const answerer = new ChatAnswerer(platform, page, job.meetingId, job.consentMessage, log, canSpeak ? (a) => speakLine(a.length > 260 ? `${a.slice(0, 260).replace(/\s+\S*$/, "")}. The rest is in the chat.` : a) : undefined, (q, a, who) => { convo.line(`${who?.trim() || "Participant"} (chat)`, q); convo.line("Mishka (chat)", a); });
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
      if (Date.now() - lastLog > 30_000) { lastLog = Date.now(); const pc = await participantCount(platform, page).catch(() => null); if (typeof pc === "number") liveBot?.setPeople(pc); log(`[${job.meetingId}] participants=${pc ?? "?"} ${waiting ? "(waiting for people)" : ""}`); }
      if (state === "alone") aloneSince ||= Date.now(); else aloneSince = 0;
      const why = peopleLeaveReason({ state, othersSeen, aloneForMs: aloneSince ? Date.now() - aloneSince : 0, waitedMs: Date.now() - joinedAt, aloneMs: ALONE_MS, waitMs });
      if (why === "everyone-left") { reason = `everyone left, alone for ${Math.round(ALONE_MS / 1000)}s`; break; }
      if (why === "nobody-joined") { reason = "nobody joined"; nobodyCame = true; break; }
      if (Date.now() - lastPing > 10_000) { lastPing = Date.now(); if (await shouldStop(job.meetingId)) { reason = "stop requested"; break; } }
    }
    await listener?.stop();
    await liveBot?.stop();
    log(`[${job.meetingId}] leaving: ${reason}`);
    await leave(page, platform);
  } catch (e) {
    await listener?.stop();
    await liveBot?.stop().catch(() => {});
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
  let segments: Segment[] = [];
  try {
    if (nobodyCame) { await complete(job.meetingId, { error: `Nobody joined during the ${Math.round((job.waitMinutes ?? 20))} minutes the bot waited, so nothing was recorded.` }); return; }
    let recorded: Segment[] = [];
    let transcribeError: Error | null = null;
    try { recorded = started ? await transcribe(file) : []; }
    catch (e) { transcribeError = e as Error; } // e.g. no Sarvam key: live listening becomes the record of what people said
    // What people said live (used when the recording could not be transcribed), shifted onto the recording clock.
    const liveSpeech = shift(listener?.segments.length ? listener.segments : (liveBot?.segments ?? []).filter((x) => x.speaker !== "Mishka"), listener?.segments.length ? listener.t0 : liveBot?.t0 ?? convo.t0, convo.t0);
    // The bot's side: what it said aloud in live mode, plus the chat conversation and anything it spoke in the other modes.
    const botSpoken = shift((liveBot?.segments ?? []).filter((x) => x.speaker === "Mishka"), liveBot?.t0 ?? convo.t0, convo.t0);
    segments = buildTranscript({ recorded, liveSpeech: recorded.length ? [] : liveSpeech, botSpoken, chat: convo.lines });
    if (transcribeError) log(`[${job.meetingId}] ${recorded.length ? "" : "using the live transcript"}: ${transcribeError.message}`);
    if (!recorded.length && !liveSpeech.length && !segments.length && transcribeError) throw transcribeError;
    log(`[${job.meetingId}] transcript: ${recorded.length} recorded, ${liveSpeech.length} live, ${botSpoken.length} bot spoken, ${convo.lines.length} chat lines, ${segments.length} total`);
    const exchanges = liveBot?.exchanges ?? [];
    await complete(job.meetingId, segments.length ? { segments, exchanges } : { error: "The bot recorded no speech." });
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
  void warmUp();
  setInterval(() => { if (warm && Date.now() - warm.at > 10 * 60_000) { const w = warm; warm = null; void w.browser.close().catch(() => {}).then(() => warmUp()); } }, 60_000);
  let stop = false;
  const halt = () => { stop = true; shuttingDown = true; };
  process.on("SIGTERM", halt);
  process.on("SIGINT", halt);
  while (!stop) {
    try {
      const job = await claim();
      if (job) { try { await runJob(job); } finally { void warmUp(); } }
      else await sleep(POLL_MS);
    } catch (e) {
      log("loop error:", (e as Error).message);
      await sleep(POLL_MS * 2);
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
