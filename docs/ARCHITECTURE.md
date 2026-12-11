# Architecture

MeetFlow (Notemaker) joins meetings, records and transcribes them, extracts tasks and decisions, and pushes them into the tools a team already uses. A voice assistant built on Gemini Live lets people schedule, search and act on meetings by speaking.

## System overview

```
                       ┌────────────────────────────────────────────────────────┐
                       │                     Browser                            │
                       │  Next.js pages · voice panel (microphone, WebSocket)   │
                       └───────┬─────────────────────────────┬──────────────────┘
                               │ HTTPS                       │ WSS (signed ticket)
                               ▼                             ▼
                ┌──────────────────────────┐      ┌──────────────────────────┐
                │   App  (Cloud Run)       │      │  Live relay (Cloud Run)  │
                │   Next.js 14, Prisma     │      │  scripts/vertex-live-    │
                │   NextAuth, Inngest      │      │  relay.ts                │
                └──┬─────────┬─────────┬───┘      └────────────┬─────────────┘
                   │         │         │                       │ WSS, Google access token
                   ▼         ▼         ▼                       ▼
        ┌────────────┐ ┌──────────┐ ┌────────────────┐  ┌──────────────────────┐
        │ Cloud SQL  │ │ Secret   │ │ Third parties  │  │ Vertex AI            │
        │ Postgres   │ │ Manager  │ │ Google, Slack, │  │ Gemini Live          │
        │ (unix sock)│ │          │ │ Jira, Notion…  │  │ (native audio)       │
        └────────────┘ └──────────┘ └────────────────┘  └──────────────────────┘

   Meeting bot worker (worker/, Docker) ──► joins Zoom / Meet / Teams, posts audio and transcript to the app
```

## Components

| Component | Location | Role |
|---|---|---|
| Web app and API | `src/app` | Pages, route handlers (`/api/*`), server actions. Next.js 14 App Router. |
| Domain logic | `src/lib` | Pipeline (transcribe, extract, route tasks), calendar, email, knowledge search, integrations, billing. |
| Database | `prisma/schema.prisma` | Postgres. Workspaces, memberships, meetings, transcripts, tasks, integrations, audit log, Gemini sessions and usage. |
| Voice assistant | `src/lib/gemini`, `src/components/voice-assistant.tsx`, `src/app/api/gemini` | Tools, safety layer, session tokens, usage tracking. See [VOICE_ASSISTANT.md](VOICE_ASSISTANT.md). |
| Live relay | `scripts/vertex-live-relay.ts`, `src/lib/gemini/vertex.ts` | Forwards the browser's audio WebSocket to Vertex AI with server-held credentials. |
| Meeting bot | `worker/` | Self-hosted container that joins calls. Alternatively Recall.ai (`BOT_PROVIDER`). |
| Background jobs | Inngest and `/api/cron/*` | Digests, calendar sync, reminders. |
| Admin panel | `control/` | Separate admin dashboard for the product family. |
| Deployment | `deploy/` | Scripts for Cloud Run. See [DEPLOYMENT.md](DEPLOYMENT.md). |

## Key flows

### Recording a meeting
1. A calendar event or pasted link triggers the bot (`src/lib/bot.ts`).
2. The bot records and the audio is transcribed (Gemini or Sarvam, `src/lib/stt.ts`).
3. `src/lib/pipeline.ts` extracts a summary, decisions, risks and tasks, then routes tasks to connected tools.
4. A recap email and notifications go out. Everything is saved in Postgres and indexed for search (embeddings).

### Starting a voice session
1. The browser calls `POST /api/gemini/token`. The server checks the user's role and rate limit, creates a `GeminiSession` row and returns the session configuration.
2. **Vertex mode:** the response includes a relay URL containing a signed ticket. **Studio mode:** it includes a Gemini ephemeral token instead.
3. The browser opens the WebSocket (to the relay, or to Gemini directly) and streams microphone audio at 16 kHz.
4. When the model calls a tool, the browser forwards it to `POST /api/gemini/tool`. The server runs it with the user's identity and role and returns the result, which the browser sends back to the model.
5. When the session ends the browser reports usage to `POST /api/gemini/usage`.

### A write action by voice (create, reschedule, cancel, notify)
```
model calls tool (no confirmation)  ─►  server returns summary + signed confirmationToken
model reads the summary aloud       ─►  user says "yes"
model calls tool again + token      ─►  server verifies token, claims it once, then executes
```
If the request breaks meeting policy, the first step returns `needsApproval` instead, and a second admin must approve before the same flow can finish.

## Data model (voice-related)

| Table | Purpose |
|---|---|
| `GeminiSession` | One row per voice session: user, model, duration, audio seconds, tokens, tool calls, estimated cost. |
| `GeminiUsageEvent` | One row per usage report, used for monthly totals and the analytics page. |
| `AuditLog` | Append-only. Also holds approval requests and decisions, the undo journal, and spent confirmation tokens (`id = confirm:<signature>`). |

## Design decisions

- **Server-side trust.** The model proposes; the server decides. Confirmation, role checks, workspace scoping and policy all run on the server.
- **No schema changes for safety features.** Approvals, undo and token claims reuse the audit log, which keeps them append-only and easy to review.
- **A relay, not browser credentials.** Vertex AI needs Google credentials and browsers cannot send authorisation headers on a WebSocket. The relay keeps credentials out of the browser entirely.
- **One database user per app.** The app owns its schema (`prisma db push` runs at start) and nothing else.
- **Stateless instances.** Any state that must be shared (confirmations, approvals, sessions) is in Postgres. Rate limits are the exception and are per instance for now.

## Tech stack

Next.js 14, React 18, TypeScript, Tailwind CSS, Prisma, PostgreSQL 16, NextAuth, Inngest, Zod, Vitest, `@google/genai`, `ws`, `google-auth-library`. Hosted on Google Cloud Run, Cloud SQL, Secret Manager and Vertex AI.
