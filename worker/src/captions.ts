import type { Page } from "playwright-core";

/**
 * Who is speaking, read from Google Meet's own live captions (Meet shows the speaker's name above each caption).
 * The bot turns captions on in its browser, reads the caption blocks a few times a second and remembers who was active when.
 * The voice model's transcript has no names; LiveBot asks `speakerBetween` to label each line.
 * Meet's class names are obfuscated and change, so the reader leans on structure: the captions region, then blocks of "Name\ntext".
 */
type Block = { speaker: string; text: string };
const BOT = "Mishka";

export class Captions {
  private timer: NodeJS.Timeout | null = null;
  private last = new Map<string, string>(); // speaker → last caption text seen
  private activity: { at: number; speaker: string }[] = [];
  private enabledAt = 0;
  private logged = 0;
  private tries = 0;
  private human: string | null = null;

  constructor(private page: Page, private log: (...a: unknown[]) => void) {}

  start() {
    this.log("[captions] watching for speaker names");
    this.timer = setInterval(() => void this.tick().catch(() => {}), 700);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** Press the captions button once. Meet only keeps the button in the page while the control bar is showing, so wake the bar first. */
  private async ensureOn() {
    if (Date.now() - this.enabledAt < 3_000) return;
    this.enabledAt = Date.now();
    await this.page.mouse.move(640 + Math.random() * 40, 760 + Math.random() * 20).catch(() => {});
    await this.page.waitForTimeout(400).catch(() => {});
    const find = () => this.page.evaluate(() => {
      const b = Array.from(document.querySelectorAll("button")).find((x) => /turn on captions/i.test(x.getAttribute("aria-label") ?? "")) as HTMLButtonElement | undefined;
      if (b) { b.click(); return "clicked"; }
      return Array.from(document.querySelectorAll("button")).map((x) => x.getAttribute("aria-label") ?? "").filter((l) => /caption|subtitle|translat/i.test(l)).join(" | ") || "none";
    }).catch(() => "error");
    let r = await find();
    if (r !== "clicked") { // this Meet layout keeps it inside the "Captions and translation" menu
      const opened = await this.page.evaluate(() => {
        const m = Array.from(document.querySelectorAll("button")).find((x) => /captions and translation|caption settings/i.test(x.getAttribute("aria-label") ?? "")) as HTMLButtonElement | undefined;
        if (m) { m.click(); return true; }
        return false;
      }).catch(() => false);
      if (opened) { await this.page.waitForTimeout(600).catch(() => {}); r = await find(); }
    }
    const turnedOn = r === "clicked";
    if (!turnedOn && this.tries < 3) this.log(`[captions] caption-related buttons: ${r}`);
    this.tries++;
    if (turnedOn) this.log("[captions] turned on");
    else if (this.tries <= 4) this.log(`[captions] button not found (try ${this.tries})`);
  }

  private async read(): Promise<Block[]> {
    return this.page.evaluate(() => {
      const region = document.querySelector('[role="region"][aria-label="Captions"]') ?? document.querySelector('[role="region"][aria-label*="aption" i]');
      if (!region) return [];
      const out: { speaker: string; text: string }[] = [];
      // One row per speaker: [name, caption text]. Known class names first, then the same shape found structurally.
      let rows = Array.from(region.querySelectorAll("div.nMcdL"));
      if (!rows.length) rows = Array.from(region.querySelectorAll("div")).filter((d) => d.children.length === 2 && ((d.children[0] as HTMLElement).innerText ?? "").trim() !== "" && !((d.children[0] as HTMLElement).innerText ?? "").includes("\n") && ((d.children[0] as HTMLElement).innerText ?? "").length < 60 && ((d.children[1] as HTMLElement).innerText ?? "").trim() !== "");
      for (const r of rows) {
        const kids = Array.from(r.children) as HTMLElement[];
        const name = ((r.querySelector(".adE6rb") as HTMLElement | null) ?? kids[0])?.innerText?.trim();
        const text = ((r.querySelector(".ygicle") as HTMLElement | null) ?? kids[1])?.innerText?.trim();
        if (name && text) out.push({ speaker: name, text });
      }
      return out;
    }).catch(() => []);
  }

  private async tick() {
    const blocks = await this.read();
    if (!blocks.length) { await this.ensureOn(); return; }
    const now = Date.now();
    for (const b of blocks) {
      const who = /^you$/i.test(b.speaker) ? BOT : b.speaker;
      if (this.last.get(who) !== b.text) {
        this.last.set(who, b.text);
        this.activity.push({ at: now, speaker: who });
        if (who !== BOT) this.human = who;
        if (this.logged < 6) { this.logged++; this.log(`[captions] ${who}: ${b.text.slice(0, 60)}`); }
      }
    }
    if (this.activity.length > 800) this.activity.splice(0, 400);
  }

  /** The most recent person (not the bot) the captions showed; in a one-to-one call that is whoever is talking. */
  lastHuman(): string | null { return this.human; }

  /** The person (not the bot) who spoke most during [from, to] (epoch ms), with a little slack either side; null when captions saw nobody. */
  speakerBetween(from: number, to: number): string | null {
    const score = new Map<string, number>();
    for (const a of this.activity) if (a.at >= from - 2500 && a.at <= to + 2500 && a.speaker !== BOT) score.set(a.speaker, (score.get(a.speaker) ?? 0) + 1);
    let best: string | null = null, n = 0;
    for (const [s, c] of score) if (c > n) { best = s; n = c; }
    return best;
  }
}
