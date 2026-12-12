import type { BrowserContext, Page } from "playwright-core";
import { speak as fetchSpeech } from "./api.js";

/**
 * Lets the bot talk. The browser's microphone is replaced by an audio stream we control: silent by default, and we play
 * synthesized speech into it only when the bot has something to say. Meet's mic button is kept muted otherwise,
 * so the bot never transmits except for the lines it speaks on purpose.
 */
const INIT = `(() => {
  let ctx, dest;
  const ensure = () => { if (!ctx) { ctx = new AudioContext({ sampleRate: 48000 }); dest = ctx.createMediaStreamDestination(); } return ctx; };
  const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => {
    if (c && c.audio) {
      ensure();
      const out = new MediaStream();
      dest.stream.getAudioTracks().forEach((t) => out.addTrack(t.clone()));
      if (c.video) { const v = await orig({ video: c.video }); v.getVideoTracks().forEach((t) => out.addTrack(t)); }
      return out;
    }
    return orig(c);
  };
  window.__botSpeak = async (b64, rate) => {
    ensure(); if (ctx.state !== 'running') await ctx.resume();
    const bin = atob(b64), n = bin.length >> 1, f = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = (bin.charCodeAt(2 * i + 1) << 8) | bin.charCodeAt(2 * i); f[i] = (v > 32767 ? v - 65536 : v) / 32768; }
    const buf = ctx.createBuffer(1, n, rate); buf.copyToChannel(f, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(dest);
    await new Promise((r) => { src.onended = r; src.start(); });
    return n / rate;
  };
})();`;

export const speechEnabled = () => process.env.BOT_SPEAK === "1";

/** Call before any page loads. */
export async function installSpeech(ctx: BrowserContext) {
  await ctx.addInitScript(INIT);
}

const MIC_ON = '[aria-label*="Turn on microphone" i]';
const MIC_OFF = '[aria-label*="Turn off microphone" i]';

/** Speaks one line in a Google Meet call. Returns false (never throws) if it could not. */
export async function sayInMeet(page: Page, meetingId: string, text: string, log: (...a: unknown[]) => void): Promise<boolean> {
  try {
    const speech = await fetchSpeech(meetingId, text);
    if (!speech) { log(`[${meetingId}] speech unavailable, skipped`); return false; }
    const on = page.locator(MIC_ON).first();
    if (await on.isVisible().catch(() => false)) await on.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(700);
    const live = await page.locator(MIC_OFF).first().isVisible().catch(() => false);
    if (!live) { log(`[${meetingId}] could not unmute to speak`); return false; }
    const secs = await page.evaluate(({ a, r }) => (window as any).__botSpeak(a, r), { a: speech.audioB64, r: speech.rate });
    log(`[${meetingId}] spoke ${Number(secs).toFixed(1)}s: ${text.slice(0, 60)}`);
    return true;
  } catch (e) {
    log(`[${meetingId}] speak failed: ${(e as Error).message}`);
    return false;
  } finally {
    // always go back to muted
    for (let i = 0; i < 4; i++) {
      if (await page.locator(MIC_ON).first().isVisible().catch(() => false)) break;
      await page.locator(MIC_OFF).first().click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(500);
    }
  }
}
