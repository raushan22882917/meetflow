/**
 * Fuzzy "was the bot addressed?" helpers. Speech-to-text often mangles a name, especially in Hinglish or noise
 * ("Mishka" becomes "मिसका", "इसका", "Miska"), so exact matching misses real calls.
 */

const D: Record<string, string> = {
  "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n",
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "च": "ch", "छ": "ch", "ज": "j", "झ": "jh", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "f", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r",
  "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "्": "", "़": "",
};

/** Rough Latin spelling of a Devanagari word (inherent vowels dropped: good enough for fuzzy matching). */
export function translit(word: string): string {
  return [...word].map((c) => D[c] ?? c).join("").toLowerCase().replace(/[^a-z]/g, "");
}

export function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

const NAMES = ["mishka", "misha", "mishra", "mishika", "miska", "meeska", "mishkha"];
/** Only for a name the recogniser split in two ("Ms K"): too close to ordinary words ("uska", "iska") to allow on its own. */
const SPLIT_NAMES = ["mska", "mshka", "miska", "mishka"];

/** A word that sounds like the bot's name. Strict for Latin text, a little looser for transliterated Devanagari. */
export function nameLike(text: string): boolean {
  const toks = text.split(/[\s,.!?;:()"']+/).filter(Boolean);
  // A name split in two by the recogniser ("Ms K", "Miss ka") is joined back up.
  const latin = (t: string) => (/[\u0900-\u097F]/.test(t) ? translit(t) : t.toLowerCase().replace(/[^a-z]/g, ""));
  for (let i = 0; i + 1 < toks.length; i++) {
    const j = latin(toks[i]) + latin(toks[i + 1]);
    if (j.length >= 3 && j.length <= 8 && latin(toks[i]).length <= 4 && SPLIT_NAMES.some((n) => lev(j, n) <= 1)) return true;
  }
  for (const raw of toks) {
    if (raw.length < 2) continue;
    const dev = /[ऀ-ॿ]/.test(raw);
    const w = dev ? translit(raw) : raw.toLowerCase().replace(/[^a-z]/g, "");
    if (w.length < 3 || w.length > 9 || !w.startsWith("m")) continue; // "uska", "iska", "kiska" are one letter from the name but are everyday words
    const limit = dev ? 2 : 1;
    if (NAMES.some((n) => lev(w, n) <= limit)) return true;
  }
  return false;
}

/** Everyday words one letter away from the name that must never count as "called by name" in longer sentences. */
const EVERYDAY = new Set(["uska", "iska", "kiska", "kisko", "miss", "must", "mask", "musk", "mishap"]);

/**
 * Looser version for the speech-to-speech path: real voices turn "Mishka" into "HMiska", "Kiska?", "Miss-ka". Only used on SHORT
 * utterances (up to 4 words), where a name-shaped word is almost always someone calling the bot, and only together with a question.
 */
export function nameLikeLoose(text: string): boolean {
  if (nameLike(text)) return true;
  const toks = text.split(/[\s,.!?;:()"']+/).filter(Boolean);
  if (toks.length > 4) return false;
  for (const raw of toks) {
    const dev = /[ऀ-ॿ]/.test(raw);
    let w = dev ? translit(raw) : raw.toLowerCase().replace(/[^a-z]/g, "");
    w = w.replace(/^h(?=m)/, ""); // "HMiska"
    if (w.length < 4 || w.length > 9) continue;
    if (EVERYDAY.has(w) && toks.length > 2) continue; // "kiska board hai" is a sentence, a lone "Kiska?" is a call
    if (NAMES.some((n) => lev(w, n) <= 1)) return true;
  }
  return false;
}

const Q = /\?|\b(kya|kab|kaun|kaise|kitna|kitne|kahan|kyun|kaunsa|what|when|who|how|where|which|why|batao|bataiye|bolo|tell)\b|क्या|कब|कौन|कैसे|कितना|कितने|कहाँ|कहां|क्यों|बताओ|बताइए|बोलो/i;
export const looksLikeQuestion = (t: string) => Q.test(t);

/** True when the heard words are (almost all) words the bot itself just said: its own voice coming back through a speaker. */
export function echoOf(heard: string, said: string): boolean {
  const tok = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const h = tok(heard), s = new Set(tok(said));
  if (h.length < 3 || !s.size) return false;
  return h.filter((w) => s.has(w)).length / h.length >= 0.7;
}

/** Edit distance of at most 1 between two lower-case words (insert, delete or swap one letter). */
const near = (a: string, b: string) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};
/** The recogniser garbles names ("Roshan" for "Raushan"): put the workspace's own spelling back when a word is one letter off a known single-word name. */
export function fixNames(text: string, vocab: string[]): string {
  const known = [...new Set(vocab.flatMap((v) => v.split(/\s+/)).filter((w) => w.length >= 5 && /^[\p{L}]+$/u.test(w)))];
  if (!known.length) return text;
  return text.replace(/\p{L}{5,}/gu, (w) => {
    const lw = w.toLowerCase();
    if (known.some((k) => k === w)) return w;
    const hit = known.find((k) => k[0].toLowerCase() === lw[0] && near(k.toLowerCase(), lw));
    return hit ?? w;
  });
}
