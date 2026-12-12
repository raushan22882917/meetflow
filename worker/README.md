# MeetFlow bot worker (self-hosted)

Joins Zoom, Google Meet and Microsoft Teams calls **as a named guest** ("Mishka (recording)"), posts your recording-consent message in the meeting chat, records the audio, transcribes it, and sends the transcript to MeetFlow for task extraction. No third-party bot vendor.

```
MeetFlow app ──(POST /api/worker/claim)──► worker ──► Chromium (Xvfb) joins the call as a guest
                                                         PulseAudio null sink ──► ffmpeg (opus)
MeetFlow app ◄─(POST /api/worker/complete)── worker ◄── Sarvam (diarized)
```

## Run it

1. In the app's `.env` set `WORKER_SECRET` to a long random string (`openssl rand -hex 32`) and restart the app.
2. Give the worker a transcription key: `SARVAM_API_KEY` (diarized, built for Hindi/Hinglish, up to 2 h). Sarvam is the only speech-to-text provider.
3. Start it:

```bash
# from the repo root, with the variables above exported or in .env
docker compose --profile bot up -d --build bot-worker
docker compose logs -f bot-worker
```

Then **Meetings → Add meeting → Send the bot to a live meeting**, or flip the bot toggle on an upcoming calendar meeting. The worker claims the job within ~5 s, joins, and waits for the host to admit it (up to 10 min).

Scale by running more containers (one meeting per container). All settings are env vars: `ACTIONFLOW_URL`, `WORKER_SECRET`, `POLL_SECONDS` (5), `ADMIT_TIMEOUT_MINUTES` (10), `KEEP_AUDIO` (set to keep recordings for debugging; default deletes them), `WORK_DIR`.

## Must know

- **Linux/Docker only.** It needs a virtual display and a virtual sound card (Xvfb + PulseAudio) to capture call audio. It won't capture audio when run directly on macOS/Windows.
- **The host must admit the bot** from the waiting room, and some tenants block anonymous guests (Google Workspace "only signed-in users", Teams "only people in my org", Zoom with "authenticated users only"). The job then fails with a clear reason on the meeting page.
- **Selectors drift.** Join automation targets each vendor's web UI (`src/join.ts`). When Zoom/Meet/Teams change their pages, update the selectors there. Failures save a screenshot to `$WORK_DIR/fail-<meetingId>.png`.
- **Consent and terms.** The bot always announces itself by name and in chat, but you are responsible for having the right to record (participant consent laws) and for complying with each platform's terms for automated clients. Zoom's browser client is intended for people; if you need a contractually sanctioned bot on Zoom/Teams use their official bot/SDK programs or a vendor like Recall.ai (the app supports both via `BOT_PROVIDER`).
- Recordings are deleted after transcription unless `KEEP_AUDIO` is set. Transcripts are encrypted at rest in the app.

## Files

`src/index.ts` job loop · `src/join.ts` per-platform join (+ end detection, chat notice) · `src/record.ts` ffmpeg · `src/transcribe.ts` Sarvam · `src/platform.ts` URL detection/rewrites (unit-tested) · `entrypoint.sh` Xvfb + PulseAudio.

## Meet needs a signed-in bot account

Google blocks most **anonymous** guests ("You can't join this video call"), especially from cloud IPs. Give the bot its own Google account instead:

1. Create a dedicated account (e.g. `notetaker@yourcompany.com`). Don't use a personal one.
2. On your computer: `cd worker && npm install && npx tsx scripts/save-google-login.ts`. A Chrome window opens; sign in, press Enter. It writes `google-state.b64`.
3. Set it on the worker: `railway variable set --service bot-worker GOOGLE_STORAGE_STATE_B64="$(cat google-state.b64)"` (or paste into your host's env), then delete the file.
4. The bot now joins as that account and shows its Google display name (set the account's name to "MeetFlow Bot"). The host still has to admit it unless the account is in the host's organization or on the invite list. **Inviting the bot's email to the calendar event** lets it in without admission in many setups.

Sessions can expire or trigger a Google security check from a new location; if joins start failing again, re-run the script. Zoom and Teams guests are less restricted, but tenants can require sign-in there too.

## Leaving an empty meeting

Every 5 s the bot reads the People/Participants count (Meet, Zoom and Teams web clients; Meet also watches for "you're the only one here"). If it is the only participant for `ALONE_SECONDS` (default `60`) it leaves, finishes the recording and sends the transcript. Silence for `SILENCE_MINUTES` (default 5) also ends the recording. The count is read from the vendors' UI, so selectors in `src/join.ts` (`COUNT_SELECTORS`) may need updating when a UI changes.

## Speaking and live voice (Google Meet)

Set `BOT_SPEAK=1` to let the bot speak, `BOT_LISTEN=1` for clip-based listening, and `BOT_LIVE=1` for the continuous Gemini Live voice session (needs `VERTEX_LIVE_RELAY_URL` on the app). See [docs/MISHKA_VOICE_BOT.md](../docs/MISHKA_VOICE_BOT.md) for how a call works, the safety rules and every variable. Source files: `src/live.ts` (live voice), `src/listen.ts` (clip listening and name matching), `src/name.ts` (fuzzy name matching), `src/convo.ts` (the bot conversation merged into the transcript), `src/speech.ts` (microphone and playback).
