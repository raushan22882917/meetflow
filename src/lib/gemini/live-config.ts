import { EndSensitivity, Modality, StartSensitivity, type LiveConnectConfig } from "@google/genai";
import { GEMINI_LIVE_SYSTEM_INSTRUCTION, GEMINI_TOOL_DECLARATIONS } from "./tools";

/** Zone assumed for "kal subah 10 baje" style requests unless the user names another. */
export const DEFAULT_TIME_ZONE = process.env.VOICE_DEFAULT_TIMEZONE || "Asia/Kolkata";

/** Spoken-language rules for Indian users: mixed-language speech, noisy lines, and no guessing. */
export const LANGUAGE_RULES = `LANGUAGE AND SPEECH RULES
- Reply in the language the user is speaking. If they mix languages (Hinglish, Tanglish, Benglish and so on), reply in the same mix, in a natural spoken style. Switch language when they switch.
- Understand Indian names, places, company names and Indic number words (ek, do, teen, paanch, dus, saadhe teen, dedh, dhai). Understand relative dates in any language: aaj, kal, parso, agle hafte, next Monday.
- Speech may be noisy, fast or on a poor phone line. Never guess a detail you did not clearly hear. If a name, email address, date, time or number is unclear, ask the user to say it again or spell it.
- Always read email addresses back letter by letter, and read times back with the day and the time zone, before asking to confirm.
- Assume ${DEFAULT_TIME_ZONE} unless the user names another time zone. Tool arguments must be ISO 8601 with the correct offset.
- If the user interrupts or corrects themselves mid-sentence ("no wait, Thursday"), drop the old detail and use the new one. Do not repeat the earlier plan.
- Keep each spoken turn short. Do not read out long lists; offer the first two or three options.`;

export function liveSystemInstruction(now = new Date()) {
  const local = new Intl.DateTimeFormat("en-IN", { timeZone: DEFAULT_TIME_ZONE, dateStyle: "full", timeStyle: "short" }).format(now);
  return `${GEMINI_LIVE_SYSTEM_INSTRUCTION}\n\n${LANGUAGE_RULES}\n\nCurrent time: ${local} (${DEFAULT_TIME_ZONE}); UTC ${now.toISOString()}.`;
}

/**
 * The one Live session config. The server locks it into the ephemeral token and
 * sends the same object to the browser, so what the browser asks for always matches.
 */
export function buildLiveConfig(now = new Date()): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: { parts: [{ text: liveSystemInstruction(now) }] },
    tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
    // Text of what was heard and said, so the panel can show it and a mis-heard name is visible.
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        // Noisy rooms: ignore short bursts (horns, clatter) as the start of speech, but still let a real interruption through,
        // and wait a little longer before deciding the speaker has finished so a pause does not cut them off.
        startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
        endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
        prefixPaddingMs: 120,
        silenceDurationMs: 600,
      },
    },
  };
}
