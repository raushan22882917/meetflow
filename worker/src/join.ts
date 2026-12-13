import type { Page } from "playwright-core";
import { isAlone, meetingUrlFor, parseParticipantCount, type Platform } from "./platform.js";

export class JoinError extends Error {}

/** Where each platform keeps its chat button and message box. */
const CHAT: Record<Platform, { open: string[]; input: string[]; shortcut?: string }> = {
  meet: { open: ['button[aria-label*="Chat with everyone" i]'], input: ['textarea[aria-label*="Send a message" i]', 'textarea[placeholder*="Send a message" i]'], shortcut: "Control+Alt+c" },
  zoom: { open: ['button[aria-label*="chat" i]', 'button:has-text("Chat")'], input: ['div[aria-label*="message" i][contenteditable]', "textarea.chat-box__chat-textarea", 'textarea[placeholder*="Type message" i]'], shortcut: undefined },
  teams: { open: ["button#chat-button", '[data-tid="chat-button"]'], input: ['[data-tid="ckeditor"]', 'div[role="textbox"]'], shortcut: undefined },
};

type Opts = { url: string; name: string; consent: string; admitTimeoutMs: number; signedIn?: boolean };

/**
 * Best-effort guest-join automation for each platform's web client. Selectors target the UIs as of writing and WILL
 * need maintenance as vendors change them — keep them isolated here. Everything optional (mic/cam toggles, chat) is
 * non-fatal; only "could not get into the meeting" throws JoinError.
 */
const tryClick = async (page: Page, sels: string[], timeout = 1500) => {
  for (const s of sels) {
    const el = page.locator(s).first();
    try { await el.click({ timeout }); return true; } catch { /* next */ }
  }
  return false;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (page: Page, sels: string[], timeout: number) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const s of sels) if (await page.locator(s).first().isVisible().catch(() => false)) return s;
    await sleep(500);
  }
  return null;
};

export async function join(page: Page, platform: Platform, o: Opts) {
  joinMarks.length = 0; joinT0 = Date.now(); consentPromise = Promise.resolve();
  // The join screen sometimes loads half-way (button missing, still checking the account): reload and try again before failing.
  for (let attempt = 1; ; attempt++) {
    await page.goto(meetingUrlFor(platform, o.url), { waitUntil: "domcontentloaded", timeout: 45_000 });
    mark("page loaded");
    try {
      if (platform === "meet") await joinMeet(page, o);
      else if (platform === "zoom") await joinZoom(page, o);
      else await joinTeams(page, o);
      return;
    } catch (e) {
      const retryable = e instanceof JoinError && /^Could not (click|find)/.test(e.message);
      if (!retryable || attempt >= 3) throw e;
      await sleep(4000 * attempt);
    }
  }
}

/* ---------------- Google Meet ---------------- */
const MEET_IN = ['button[aria-label*="Leave call" i]'];
async function joinMeet(page: Page, o: Opts) {
  await tryClick(page, ['button:has-text("Got it")', 'button:has-text("Dismiss")'], 1000);
  const JOIN = ['button:has-text("Ask to join")', 'button:has-text("Join now")', 'button:has-text("Switch here")'];
  // Guests see a name box; a signed-in bot account goes straight to the join button.
  const first = await waitFor(page, ['input[aria-label="Your name"]', 'input[placeholder="Your name"]', ...JOIN], 25_000);
  const body = async () => (await page.locator("body").innerText().catch(() => "")).slice(0, 400);
  if (!first) throw new JoinError(`Could not find the Meet join screen. Page said: ${(await body()).replace(/\s+/g, " ").slice(0, 160)}`);
  mark("join screen found");
  if (first.startsWith("input")) await page.fill(first, o.name);
  const t = await body();
  if (/you can't join this video call|can't join this video call/i.test(t) && !(await waitFor(page, JOIN, 500)))
    throw new JoinError(o.signedIn
      ? "Google refused the bot's account for this meeting. The host may restrict it to their organization, or Google asked the account to verify (re-run the login script)."
      : "Google blocks anonymous guests for this meeting. Give the bot its own signed-in Google account (worker/README.md → \"Meet needs a signed-in bot account\").");
  await tryClick(page, ['[aria-label*="Turn off microphone" i]'], 800);
  // Camera stays on: the worker feeds a branded tile (logo + "Recording") as the bot's video.
  // The button can take a few seconds to enable after the name is typed, and Meet shows "Checking..." first.
  const joinSel = await waitFor(page, JOIN, 20_000); // click the button that is actually there: trying the absent ones first cost 8 s each
  if (!joinSel || !(await tryClick(page, [joinSel], 8000)))
    throw new JoinError(`Could not click Ask to join / Join now. Page said: ${(await body()).replace(/\s+/g, " ").slice(0, 160)}`);
  mark("join clicked");
  await admitted(page, MEET_IN, ["denied your request", "You can't join this video call", "removed from the meeting"], o.admitTimeoutMs);
  mark("admitted");
  await muteMic(page);
  mark("muted");
  consentPromise = sendChat(page, CHAT.meet.open, CHAT.meet.input, o.consent, CHAT.meet.shortcut).then(() => mark("notice posted"), () => mark("notice failed"));
}
export const meetEnded = async (page: Page) => {
  // Redirected away from the call (landing page / home / feedback screen)?
  if (!/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i.test(page.url())) return true;
  // Never read the whole page: the chat panel is open, and a message like "rejoin karo" or "meeting ended?" used to make
  // the bot leave mid-call and cut the transcript short. Still in the call = the Leave-call button is there.
  if (await page.locator(MEET_IN[0]).count().catch(() => 0)) return /you were removed|you've been removed/i.test(await dialogText(page));
  return true;
};
/** Text of open dialogs only (end-of-meeting / removed notices), never the chat or captions. */
const dialogText = (page: Page) => page.locator('[role="dialog"], [role="alertdialog"], .zm-modal').allInnerTexts().then((a) => a.join("\n")).catch(() => "");
export const meetAlone = async (page: Page) => page.getByText(/(you're|you’re) the only one here|everyone else (has )?left/i).first().isVisible().catch(() => false);

/* ---------------- Zoom (web client) ---------------- */
const ZOOM_IN = ['button[aria-label*="Leave" i]', "#wc-footer", ".footer__leave-btn", 'button:has-text("Leave")'];
async function joinZoom(page: Page, o: Opts) {
  await tryClick(page, ['button:has-text("Accept")', "#onetrust-accept-btn-handler"], 1000);
  const nameBox = await waitFor(page, ["#input-for-name", 'input[placeholder*="name" i]'], 25_000);
  if (!nameBox) throw new JoinError("Could not find the Zoom web-client join form (the host may disallow browser joins).");
  await page.fill(nameBox, o.name);
  await tryClick(page, ["button.preview-join-button", 'button:has-text("Join")'], 5000);
  await admitted(page, ZOOM_IN, ["meeting has been ended", "invalid meeting", "Meeting passcode"], o.admitTimeoutMs, ['text=/Join Audio by Computer/i']);
  await tryClick(page, ['button:has-text("Join Audio by Computer")', "button.join-audio-by-voip__join-btn"], 5000);
  await tryClick(page, ['button[aria-label*="mute" i]'], 800);
  await sendChat(page, CHAT.zoom.open, CHAT.zoom.input, o.consent);
}
export const zoomEnded = async (page: Page) => {
  // Dialogs only: the open chat panel can contain the same words ("has the host ended it?") and must not end the recording.
  if (/meeting has been ended|host has ended|removed you from|You have left the meeting/i.test(await dialogText(page))) return true;
  return !(await waitFor(page, ZOOM_IN, 1000)); // the call controls are gone
};

/* ---------------- Microsoft Teams (web) ---------------- */
const TEAMS_IN = ['button#hangup-button', '[data-tid="hangup-main-btn"]', 'button[aria-label*="Leave" i]'];
async function joinTeams(page: Page, o: Opts) {
  await tryClick(page, ['button:has-text("Continue on this browser")', 'a:has-text("Continue on this browser")', '[data-tid="joinOnWeb"]'], 8000);
  const nameBox = await waitFor(page, ['input[data-tid="prejoin-display-name-input"]', 'input[placeholder*="name" i]'], 30_000);
  if (!nameBox) throw new JoinError("Could not find the Teams join form (tenant may require sign-in).");
  await page.fill(nameBox, o.name);
  await tryClick(page, ['[data-tid="toggle-mute"]', '[aria-label*="Mute" i]'], 800);
  await tryClick(page, ['[data-tid="toggle-video"]', '[aria-label*="Turn camera off" i]'], 800);
  if (!(await tryClick(page, ['[data-tid="prejoin-join-button"]', 'button:has-text("Join now")'], 5000))) throw new JoinError("Could not click Join now.");
  await admitted(page, TEAMS_IN, ["can't join this meeting", "Meeting not found"], o.admitTimeoutMs);
  await sendChat(page, CHAT.teams.open, CHAT.teams.input, o.consent);
}
export const teamsEnded = async (page: Page) => !(await waitFor(page, TEAMS_IN, 1000));

/* ---------------- shared ---------------- */
/** How long the bot waited to get in. A long wait means a person was in the call and let it in. */
export const joinResult = { admittedAfterMs: 0 };
/** Where the time goes while joining, for the log: [label, ms since join started]. */
export const joinMarks: [string, number][] = [];
let joinT0 = Date.now();
export const mark = (label: string) => { joinMarks.push([label, Date.now() - joinT0]); };
/** The recording notice is typed in the background (Meet only) so the live voice session can start meanwhile; index.ts awaits it. */
export let consentPromise: Promise<unknown> = Promise.resolve();

async function admitted(page: Page, inMeeting: string[], fatalText: string[], timeout: number, alsoOk: string[] = []) {
  const start = Date.now();
  const end = start + timeout;
  while (Date.now() < end) {
    if (await waitFor(page, [...inMeeting, ...alsoOk], 700)) { joinResult.admittedAfterMs = Date.now() - start; return; }
    const txt = (await page.locator("body").innerText().catch(() => "")).toLowerCase();
    for (const f of fatalText) if (txt.includes(f.toLowerCase())) throw new JoinError(`Join blocked: "${f}"`);
  }
  throw new JoinError("Not admitted to the meeting (waiting room timed out). Ask the host to admit “Mishka”.");
}

/**
 * The bot must never transmit audio. Chromium's fake microphone is also silent (see the Dockerfile), but belt and braces:
 * click Mute until Meet shows "Turn on microphone", which means the mic is off.
 */
export async function muteMic(page: Page) {
  for (let i = 0; i < 6; i++) {
    if (await page.locator('[aria-label*="Turn on microphone" i]').first().isVisible().catch(() => false)) return true; // already muted
    await tryClick(page, ['[aria-label*="Turn off microphone" i]', 'button[aria-label*="Mute" i]'], 600);
    await sleep(350);
  }
  return page.locator('[aria-label*="Turn on microphone" i]').first().isVisible().catch(() => false);
}

/** Closes any pop-up dialog (Meet shows tips and notices that sit on top of the page and swallow clicks). Never throws. */
export async function dismissDialogs(page: Page) {
  for (let i = 0; i < 3; i++) {
    const btn = page.locator('[role="dialog"] button, [role="alertdialog"] button').filter({ hasText: /^(got it|dismiss|close|ok|okay|continue|not now|no thanks|maybe later|skip|done)$/i }).first();
    if (await btn.isVisible().catch(() => false)) { await btn.click({ timeout: 1500 }).catch(() => {}); await sleep(400); continue; }
    if (await page.locator('[role="dialog"], [role="alertdialog"]').first().isVisible().catch(() => false)) { await page.keyboard.press("Escape").catch(() => {}); await sleep(400); continue; }
    break;
  }
}

/** Result of the last chat attempt, read by the job loop so the app can tell the host when the notice could not be posted. */
export const chatResult: { posted: boolean; reason?: string } = { posted: false };

/**
 * Post the recording notice in the meeting chat. Never fatal. The chat panel is often not ready right after admission and a
 * blind click can also close a panel that is already open, so: wait for the UI to settle, check for the input first, and only
 * then (re)open the panel, retrying a few times (button click, then the Meet keyboard shortcut).
 */
async function sendChatNow(page: Page, openBtn: string[], inputSel: string[], text: string, shortcut?: string, track = true): Promise<boolean> {
  const INPUTS = [...inputSel, 'textarea[aria-label*="message" i]', 'textarea[placeholder*="message" i]', '[contenteditable="true"][aria-label*="message" i]'];
  try {
    await sleep(3000);
    let sel: string | null = null;
    for (let attempt = 0; attempt < 5 && !sel; attempt++) {
      sel = (await waitFor(page, INPUTS, attempt === 0 ? 800 : 1500)) ?? null;
      if (sel) break;
      if (attempt % 2 === 0 || !shortcut) await tryClick(page, openBtn, 2500);
      else await page.keyboard.press(shortcut).catch(() => {});
      await sleep(1500);
    }
    if (!sel) {
      // Diagnostics so selectors can be fixed from the logs.
      const labels = await page.$$eval("button", (bs) => bs.map((b) => b.getAttribute("aria-label") || b.textContent?.trim() || "").filter(Boolean).slice(0, 40)).catch(() => []);
      const boxes = await page.$$eval("textarea,[contenteditable=true],input[type=text]", (els) => els.map((e) => `${e.tagName}:${e.getAttribute("aria-label") ?? e.getAttribute("placeholder") ?? ""}`).slice(0, 10)).catch(() => []);
      const note = (await page.locator("body").innerText().catch(() => "")).match(/chat[^\n]{0,60}(turned off|disabled|not available)[^\n]{0,40}/i)?.[0];
      const bodyText = (await page.locator("body").innerText().catch(() => "")).toLowerCase();
      if (!track) return false;
      chatResult.posted = false;
      chatResult.reason = /chat isn.t available|chat is (turned )?off|chat has been (turned )?off|chat is disabled/.test(bodyText) ? "chat is turned off in this meeting" : "the chat box could not be found";
      console.warn("[chat] input not found; consent notice not posted.", note ? `Page says: ${note}.` : "", "buttons=", JSON.stringify(labels), "inputs=", JSON.stringify(boxes));
      return false;
    }
    await dismissDialogs(page);
    await page.click(sel, { timeout: 6000 }).catch(() => page.click(sel, { force: true, timeout: 6000 }));
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      await page.keyboard.type(lines[i], { delay: 4 });
      if (i < lines.length - 1) await page.keyboard.press("Shift+Enter"); // new line inside one message
    }
    await page.keyboard.press("Enter");
    if (track) { chatResult.posted = true; console.log("[chat] consent notice posted"); }
    return true;
  } catch (e) {
    console.warn("[chat] failed:", (e as Error).message);
    return false;
  }
}

/** Messages are typed one at a time: two typed at once would interleave their letters into garbage. */
let chatChain: Promise<unknown> = Promise.resolve();
function sendChat(...a: Parameters<typeof sendChatNow>): Promise<boolean> {
  const run = chatChain.then(() => sendChatNow(...a), () => sendChatNow(...a));
  chatChain = run.catch(() => {});
  return run;
}

/** Post a message in the meeting chat (used for answers). */
let chatLock: Promise<unknown> = Promise.resolve();
/** Every chat message goes through one lock: two messages typed at the same moment come out interleaved ("I understand you'd lI am unable…"). */
export const postChat = (platform: Platform, page: Page, text: string): Promise<boolean> => {
  const run = chatLock.then(() => postChatNow(platform, page, text), () => postChatNow(platform, page, text));
  chatLock = run.catch(() => false);
  return run;
};
const postChatNow = (platform: Platform, page: Page, text: string) => sendChat(page, CHAT[platform].open, CHAT[platform].input, text, CHAT[platform].shortcut, false);

let lastReopen = 0;
/** Messages currently shown in the chat panel, oldest first. Opens the panel when it is closed. Selectors are isolated here. */
export async function readChat(platform: Platform, page: Page): Promise<{ id: string; sender: string; text: string }[]> {
  const read = () => page.evaluate((p) => {
    const text = (n: Element) => ((n as HTMLElement).innerText ?? "").trim();
    if (p === "meet") {
      return Array.from(document.querySelectorAll("[data-message-id]")).map((n) => ({
        id: n.getAttribute("data-message-id") ?? "",
        sender: n.closest("[data-sender-name]")?.getAttribute("data-sender-name") ?? "",
        text: text(n.querySelector('[jsname="dTKtvb"]') ?? n),
      }));
    }
    const sel = p === "zoom" ? '[class*="chat-message__text"], .chat-item__chat-info-content' : '[data-tid="chat-pane-message"], [data-tid="message-body"]';
    return Array.from(document.querySelectorAll(sel)).map((n, i) => ({ id: `${i}`, sender: "", text: text(n) }));
  }, platform).catch(() => []);
  let msgs = await read();
  if (!msgs.length && Date.now() - lastReopen > 30_000 && !(await waitFor(page, [...CHAT[platform].input], 300))) {
    lastReopen = Date.now();
    await tryClick(page, [...CHAT[platform].open], 1500); // panel got closed: reopen it so new messages render
    await sleep(800);
    msgs = await read();
  }
  return msgs.filter((m) => m.text);
}

/** Click Leave so the bot disappears from the participant list instead of hanging around. Never throws. */
export async function leave(page: Page, platform: Platform) {
  const sels = platform === "meet" ? MEET_IN : platform === "zoom" ? ZOOM_IN : TEAMS_IN;
  try {
    if (await tryClick(page, sels, 2000)) {
      await tryClick(page, ['button:has-text("Leave meeting")', 'button:has-text("Leave")'], 1500); // Zoom confirm
      await sleep(1500);
    }
  } catch { /* closing the browser removes us anyway */ }
}

export const hasEnded = (p: Platform, page: Page) => (p === "meet" ? meetEnded(page) : p === "zoom" ? zoomEnded(page) : teamsEnded(page));

/** Where each platform shows the head-count: the People/Participants button's label or its badge. */
const COUNT_SELECTORS: Record<Platform, string[]> = {
  meet: ['button[aria-label*="Show everyone" i]', 'button[aria-label*="People" i]', '[aria-label*="participants" i]'],
  zoom: ['button[aria-label*="participants" i]', ".footer-button__number-counter", "#participants-ul + *"],
  teams: ["#roster-button", '[data-tid="calling-participants-button"]', 'button[aria-label*="People" i]', 'button[aria-label*="Participants" i]'],
};

/**
 * Number of people in the call including the bot, or null when the UI doesn't show one. Tries the People/Participants
 * control first, then (Meet) the people on screen: the bot's own window often has no People button at all.
 */
export async function participantCount(platform: Platform, page: Page): Promise<number | null> {
  for (const sel of COUNT_SELECTORS[platform]) {
    const el = page.locator(sel).first();
    if (!(await el.count().catch(() => 0))) continue;
    const label = (await el.getAttribute("aria-label").catch(() => null)) ?? "";
    const text = (await el.innerText().catch(() => "")) ?? "";
    const n = parseParticipantCount(`${label} ${text}`.trim());
    if (n !== null) return n;
  }
  if (platform === "meet") {
    // Any labelled control that carries a head-count (e.g. "People 2"), else the number of distinct participant tiles.
    const viaDom = await page.evaluate(() => {
      for (const el of Array.from(document.querySelectorAll("[aria-label]"))) {
        const l = el.getAttribute("aria-label") ?? "";
        if (/^(show everyone|people|participants)\b/i.test(l)) { const m = `${l} ${(el as HTMLElement).innerText ?? ""}`.match(/\d+(?!.*\d)/); if (m) return Number(m[0]); }
      }
      const ids = new Set(Array.from(document.querySelectorAll("[data-participant-id]")).map((e) => e.getAttribute("data-participant-id")));
      // Tiles undercount (a screen share or spotlight hides people), so they can prove others are here but never that the bot is alone.
      return ids.size >= 2 ? ids.size : null;
    }).catch(() => null);
    return viaDom;
  }
  return null;
}

/** Who is in the call besides the bot: "others" (2+ people), "alone" (just the bot) or "unknown" (the page shows no count). */
export async function peopleState(platform: Platform, page: Page): Promise<"others" | "alone" | "unknown"> {
  const n = await participantCount(platform, page).catch(() => null);
  if (n !== null) return n >= 2 ? "others" : "alone";
  return platform === "meet" && (await meetAlone(page)) ? "alone" : "unknown";
}

/** Alone in the call: the count says so, or (Meet) the "you're the only one here" notice is up. */
export async function isAloneInCall(platform: Platform, page: Page): Promise<boolean> {
  if (isAlone(await participantCount(platform, page))) return true;
  return platform === "meet" ? meetAlone(page) : false;
}

/** Raises (or lowers) the bot's hand in Google Meet so people see it wants to speak. Returns true when the state changed. Never throws. */
export async function setHand(page: Page, up: boolean): Promise<boolean> {
  try {
    await dismissDialogs(page);
    const btn = page.locator(up ? 'button[aria-label*="Raise hand" i]' : 'button[aria-label*="Lower hand" i]').first();
    if (!(await btn.isVisible().catch(() => false))) return false;
    await btn.click({ timeout: 3000 });
    return true;
  } catch { return false; }
}
