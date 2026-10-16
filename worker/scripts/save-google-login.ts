/**
 * One-time helper: sign the bot's Google account in with a real, visible Chrome window; the session is saved
 * automatically the moment the login is detected (no keypress needed). Run on YOUR computer, not in the container:
 *
 *   cd worker && npx tsx scripts/save-google-login.ts
 *
 * Writes google-state.b64 — set it as GOOGLE_STORAGE_STATE_B64 on the worker. Use a DEDICATED account
 * (e.g. notemaker.autobot360@gmail.com), never a personal one: the session grants access to it.
 */
import { chromium } from "playwright-core";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LOGIN_COOKIES = ["SID", "__Secure-1PSID", "__Secure-3PSID", "SAPISID"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const profile = mkdtempSync(join(tmpdir(), "af-google-"));
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: "chrome",
    headless: false,
    locale: "en-US",
    ignoreDefaultArgs: ["--enable-automation"], // Google refuses sign-in in obviously automated browsers
    args: ["--disable-blink-features=AutomationControlled"],
  });
  let closed = false;
  ctx.on("close", () => (closed = true));
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto("https://accounts.google.com/signin/v2/identifier?service=mail");
  console.log("\nSign in to the BOT's Google account in the Chrome window that just opened (finish any verification).");
  console.log("Leave the window open — this script saves the session automatically once you are signed in. (Waiting up to 10 min…)\n");

  const deadline = Date.now() + 10 * 60_000;
  let signedIn = false;
  while (!closed && Date.now() < deadline) {
    const names = new Set((await ctx.cookies().catch(() => [])).map((c) => c.name));
    if (LOGIN_COOKIES.some((n) => names.has(n))) { signedIn = true; break; }
    await sleep(2000);
  }
  if (!signedIn) {
    console.error(closed ? "✗ The Chrome window was closed before sign-in finished. Run the script again and leave the window open." : "✗ Timed out waiting for sign-in. Run the script again.");
    process.exit(1);
  }

  console.log("✓ Signed in. Finishing…");
  await page.goto("https://meet.google.com").catch(() => {}); // sets Meet cookies too
  await sleep(3000);
  const state = await ctx.storageState();
  await ctx.close().catch(() => {});
  const b64 = Buffer.from(JSON.stringify(state)).toString("base64");
  writeFileSync("google-state.b64", b64, { mode: 0o600 });
  console.log(`✓ Saved google-state.b64 (${b64.length} chars, ${state.cookies.length} cookies). Tell Claude it's done.`);
})();
