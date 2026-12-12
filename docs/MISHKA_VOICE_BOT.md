# Mishka, the voice meeting bot

Mishka is a self-hosted bot that joins a Google Meet call, records it, and answers questions in the chat and out loud.

## How a call works

1. You schedule a meeting with the bot switched on (or send it to a live link). The app marks the meeting for the self-hosted worker.
2. The worker (`worker/`) claims it, opens Chromium on a virtual display, and joins as a signed-in Google account. It posts a recording notice in the chat and greets the room aloud.
3. **Chat**: it reads the chat. A question that starts with its name is answered from your knowledge base and past meeting notes, in the chat, and a short version is spoken.
4. **Voice** (`BOT_LIVE=1`): the call audio is streamed as 16 kHz PCM to Gemini Live through a Vertex relay. The bot answers only when it hears its name. The model's first audio is held for up to 6 s and played the moment the name is confirmed. The microphone is muted by default, unmuted only while it speaks, and muted again afterwards.
5. **Stuck detection**: if someone says in words that they do not know or are stuck, and the notes answer it, the bot raises its hand, asks permission in the chat, and speaks only after hearing a yes.
6. When the meeting ends, the worker merges everything into the meeting transcript: what people said, the chat questions, the bot's chat answers and its spoken answers, in time order. The app then writes the summary, decisions and tasks, and saves the notes back into the knowledge base.

## Safety rules built in

- It never speaks unless addressed by name (or in a short follow-up window, and only for questions).
- It never agrees to do tasks or makes commitments; it only answers from the notes.
- Asking to speak unprompted is allowed only after someone says they are stuck, once every two minutes.
- Chat messages are sent one at a time so they cannot interleave.
- The bot announces itself by name and in chat. **You are responsible for consent to record** under local law.

## Running it

```bash
cp .env.example .env              # set WORKER_SECRET, GEMINI / Vertex settings
docker compose --profile bot up -d --build bot-worker
```

Environment variables for the worker:

| Variable | Meaning |
|---|---|
| `ACTIONFLOW_URL`, `WORKER_SECRET` | App URL and shared secret (`openssl rand -hex 32`) |
| `GOOGLE_STORAGE_STATE_B64` | Signed-in Google session for the bot account (see `worker/README.md`) |
| `BOT_SPEAK=1` | The bot may speak (Google Meet only) |
| `BOT_LISTEN=1` | Clip-based listening and answering |
| `BOT_LIVE=1` | Continuous Gemini Live voice (preferred; needs the Vertex relay) |
| `BOT_VOICE` | Gemini voice name (default `Kore`) |
| `BOT_PERMISSION_SECONDS` | How long it waits for a yes (default 15) |
| `BOT_CONVERSATION_SECONDS` | Follow-up window after an answer (default 15) |
| `LISTEN_MIN_RMS` | Sound level below which audio is ignored (default 450) |
| `SARVAM_API_KEY` | Optional: transcribe the full recording. Without it the live transcript is used |

## Known limits

- Reply time is typically 2-4 seconds in a real call (Gemini itself needs 1.5-2 s); the speech transcript that confirms the name arrives later than the audio.
- In noisy Hinglish the speech recogniser sometimes garbles the bot's name; the bot then stays silent rather than guess.
- Spoken replies work in Google Meet only. Zoom and Teams are recorded and answered in chat.
