# Voice assistant (Gemini Live)

A real-time, speech-to-speech assistant that understands mixed Indian languages (Hinglish, Tanglish and others) and **acts**: it searches meetings, checks calendars, books and moves meetings, creates tasks and sends notifications. It is built on the Gemini Live API, served through Vertex AI on Google Cloud, with the AI Studio key as a fallback.

## What it can do

| Tool | Type | What it does | Confirmation |
|---|---|---|---|
| `search_meetings` | read | Search past meetings, transcripts, summaries and decisions | no |
| `search_enterprise_knowledge` | read | Search uploaded knowledge docs and synced Google Drive files, with optional Google Search grounding | no |
| `check_calendar_availability` | read | Google Calendar free/busy for attendees | no |
| `find_common_slots` | read | Common free slots across attendees | no |
| `prepare_meeting` | read | Briefing: open tasks, recent decisions, related knowledge | no |
| `create_meeting_notes` | read | Full structured notes for a meeting | no |
| `check_approval_status` | read | State of a request that needed approval | no |
| `create_meeting` | **write** | Calendar event with a Google Meet link; can add the recording bot | **yes**, plus policy and approval |
| `reschedule_meeting` | **write** | Move a meeting, with conflict detection | **yes**, plus policy and approval |
| `cancel_meeting` | **write** | Cancel a meeting and its invite | **yes** |
| `create_meeting_bot` | **write** | Send the recording bot to a Meet, Zoom or Teams URL | **yes** |
| `create_tasks` | **write** | Create tasks and sync to connected project tools | **yes** |
| `send_notification` | **write** | Email, Slack or in-app message. Cannot be undone | **yes** |
| `undo_last_action` | **write** | Reverse the last voice action (30 minute window) | **yes** |

Write tools need the **Member** role. The assistant also reads back email addresses letter by letter and times with day and time zone before asking for a yes.

## How it behaves

- **Languages.** Replies in the language the user speaks, and in the same mix when they mix. Understands Indic number words (*ek, do, teen, dedh, dhai*) and relative dates (*aaj, kal, parso, agle hafte*). Time zone defaults to `VOICE_DEFAULT_TIMEZONE` (Asia/Kolkata).
- **Interruptions.** The user can cut in at any time; playback stops at once and the model drops the abandoned plan.
- **Noisy places.** Speech detection is tuned so short bursts (horns, clatter) do not start a turn, while a real interruption still gets through. The browser applies echo cancellation and noise suppression.
- **No guessing.** If a name, address, date or number was not clearly heard, the assistant asks again.
- **Latency.** The panel shows time to first reply (last and average) and a log of each tool call with its duration.

## Safety layer

The model is never the authority. See [SECURITY.md](../SECURITY.md) for the full list.

1. **Confirmation token.** A write tool first returns a summary and a signed token. Only a second call with `confirmed=true` and the unchanged arguments plus that token runs. The token is bound to tool, arguments, user and workspace, expires in 5 minutes and works once, across all server instances.
2. **Meeting policy** (`src/lib/gemini/policy.ts`). Working days Mon–Fri, 09:00–19:00 local, at most 120 minutes. Configure with `MEETING_POLICY_START_HOUR`, `MEETING_POLICY_END_HOUR`, `MEETING_POLICY_MAX_MIN`. A request outside policy is not refused; it needs approval.
3. **Second-person approval.** An admin other than the requester approves or rejects on the **Approvals** page (`/approvals`). Admins are notified in the inbox. An approval is valid for 24 hours and works once.
4. **Duplicate and conflict checks.** A meeting with the same title and time is flagged unless the user insists; calendar conflicts are reported with alternative slots.
5. **Undo.** Created, moved and cancelled meetings and created tasks can be reversed for 30 minutes.

## API

| Route | Method | Min role | Purpose |
|---|---|---|---|
| `/api/gemini/token` | POST | Viewer | Create a session; returns configuration and either a relay URL with a signed ticket (Vertex) or an ephemeral token (Studio). 10 per 10 min per user. |
| `/api/gemini/tool` | POST | Viewer (writes need Member) | Run one tool for the signed-in user. 120 per minute per user. |
| `/api/gemini/usage` | POST, GET | Viewer | Report and read usage and estimated cost. |
| `/api/gemini/approvals` | GET, POST | Admin | List pending approvals; approve or reject one. |
| `/api/google-workspace/files` | GET, POST | Viewer / Member | List Google Drive documents; sync one into the knowledge base. |

## Backends

| Mode | When | How the browser connects |
|---|---|---|
| **Vertex AI** (default when configured) | `GOOGLE_CLOUD_PROJECT` and `VERTEX_LIVE_RELAY_URL` are set | WebSocket to the relay with a signed ticket in the URL. The relay authenticates to Vertex with a service account. |
| **AI Studio** (fallback) | `GEMINI_API_KEY` set, or `GEMINI_LIVE_BACKEND=studio` | Direct to Gemini with a one-time ephemeral token created by the server. |

### Relay details
- Entry: `scripts/vertex-live-relay.ts`. Run locally with `npm run live-relay`.
- Browser connects to `wss://<relay>/<ticket>/ws/...`. The ticket is `base64url(json).hmac`, valid for 2 minutes, for one connection.
- Checks, in order: `Origin` allowed, ticket valid and unused, capacity available. Then it fetches a Google access token and opens the Vertex Live socket.
- The first message from the browser (session setup) has its model replaced with the server's `VERTEX_LIVE_MODEL`.
- Limits: `VERTEX_LIVE_MAX_CONNECTIONS` (default 200) and `VERTEX_LIVE_MAX_SESSION_MS` (default 30 minutes).

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `GOOGLE_CLOUD_PROJECT` | none | Enables Vertex mode with `VERTEX_LIVE_RELAY_URL` |
| `GOOGLE_CLOUD_LOCATION` | `us-central1` | Vertex region |
| `VERTEX_LIVE_MODEL` | `gemini-live-2.5-flash-native-audio` | Model on Vertex |
| `VERTEX_LIVE_RELAY_URL` | none | Public `wss://` address of the relay |
| `VERTEX_LIVE_RELAY_ORIGINS` | `NEXTAUTH_URL` | Comma-separated browser origins the relay accepts |
| `GEMINI_LIVE_BACKEND` | auto | Set to `studio` to force the AI Studio path |
| `GEMINI_API_KEY`, `GEMINI_LIVE_MODEL` | none, `gemini-2.5-flash-native-audio-preview-12-2025` | AI Studio path |
| `VOICE_DEFAULT_TIMEZONE` | `Asia/Kolkata` | Time zone assumed for spoken times |
| `MEETING_POLICY_START_HOUR`, `_END_HOUR`, `_MAX_MIN` | 9, 19, 120 | Meeting policy |

## Try it locally

```bash
cp .env.example .env            # set DATABASE_URL, NEXTAUTH_SECRET, ENCRYPTION_KEY, GEMINI_API_KEY
npm install && npx prisma db push && npm run dev
# open http://localhost:3000, sign in, click the microphone button (bottom right)
```

For Vertex locally, also set `GOOGLE_CLOUD_PROJECT`, `VERTEX_LIVE_RELAY_URL=ws://localhost:8787`, point `GOOGLE_APPLICATION_CREDENTIALS` at a service-account key with `roles/aiplatform.user`, and run `npm run live-relay` in a second terminal.

## Tests

`npm test` runs `tests/gemini-tools.test.ts` (tools, confirmation, undo, approvals, workspace isolation), `tests/gemini-safety.test.ts` (replay across instances, signing secret), `tests/gemini-live-config.test.ts` and `tests/vertex-live.test.ts` (tickets, model paths, switch).

## Known limits

- The Live model on AI Studio is a preview model and may change. Check availability in your Vertex region before a demo.
- Vernacular quality depends on the model. The prompt and detection settings support Indian languages and noise, but accuracy has not been measured across dialects.
- Usage and cost figures are estimates reported by the browser, not billing data.
