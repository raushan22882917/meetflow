# MeetFlow

**A voice-first AI teammate for meetings and business records, built on Gemini Live (Vertex AI).**

MeetFlow turns spoken instructions into completed business actions. Its meeting bot, **Mishka**, joins Google Meet, stays quiet until someone says its name, then answers out loud in English, Hindi or Hinglish from your team's files and past meeting notes. A **voice ledger** turns a spoken record ("Raju ko 40 boxes deliver kiye, 12000 rupaye") into a ledger entry after a spoken read-back and a yes, with undo and human approval where it matters. Every action is visible on the dashboard.

Live demo: <https://meetflow.autobot360.com> · Built for the Hack2skill **Build with Gemini** hackathon, challenge *Voice-Driven Agentic Workflow Automation*.

## What it does

| Capability | How it works | Where in the code |
|---|---|---|
| **Real-time voice (speech to speech)** | Gemini Live native audio over a Vertex AI relay; first audio typically 1.5-2 s after the question ends | `src/lib/gemini/`, `scripts/vertex-live-relay.ts`, `worker/src/live.ts` |
| **Mishka, the meeting bot** | Self-hosted Docker worker joins Google Meet as a signed-in guest, records, answers in chat and aloud, raises its hand when people are stuck | `worker/` , [docs/MISHKA_VOICE_BOT.md](docs/MISHKA_VOICE_BOT.md) |
| **Hinglish and code-switching** | Replies in the speaker's language mix; understands Indian names and number words; never guesses unclear details | `src/lib/gemini/live-config.ts` |
| **Voice ledger** | `log_ledger_entry` tool: checks for missing details, low confidence, duplicates and limits, reads back, needs a spoken yes, supports undo | `src/lib/gemini/ledger.ts`, `src/app/(app)/ledger/` |
| **Tools and orchestration** | 16 tools: calendar, meetings, tasks, notifications, knowledge search, approvals, undo, ledger, rewrite | `src/lib/gemini/tools.ts` |
| **Human in the loop** | Out-of-policy actions need a second person's approval; the bot asks permission before speaking unprompted | `src/lib/gemini/approvals.ts`, `src/app/(app)/approvals/` |
| **Transaction safety** | One-use signed confirmation token per write, undo window of 30 minutes | `src/lib/gemini/safety.ts` |
| **Full conversation record** | Chat questions, the bot's answers (chat and spoken) and what people said are merged into the meeting transcript | `worker/src/convo.ts`, `src/app/api/worker/complete/route.ts` |
| **Knowledge base** | Uploaded files, Drive docs and every processed meeting's notes feed the bot's answers | `src/lib/knowledge.ts` |
| **Rewrite for any audience** | One meeting becomes an email, Slack, WhatsApp, SMS or voice script, for 4 audiences in 8 languages | `src/lib/repurpose.ts` |
| **Meeting to action** | Transcript to summary, decisions, tasks with owners and deadlines, approval, then sync to Jira, Asana, Trello, Notion, ClickUp, Sheets | `src/lib/pipeline.ts`, `src/lib/integrations/` |

## Architecture

```
Google Meet call
   |  audio (PulseAudio -> ffmpeg 16 kHz PCM)            chat (Playwright)
   v                                                      v
Bot worker (Docker: Chromium + Xvfb)  <---- claim / complete ---->  MeetFlow app (Next.js on Cloud Run)
   |  wss, signed one-use ticket                                     |  Prisma + Cloud SQL (Postgres)
   v                                                                 |  Inngest-style jobs, Gemini, Cloud TTS
Vertex relay (Cloud Run)  <---->  Gemini Live (gemini-live-2.5-flash-native-audio)
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/VOICE_ASSISTANT.md](docs/VOICE_ASSISTANT.md) and [docs/MISHKA_VOICE_BOT.md](docs/MISHKA_VOICE_BOT.md).

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind · Prisma 5 / PostgreSQL · NextAuth · Gemini (`@google/genai`) on Vertex AI · Google Cloud Run, Cloud SQL, Secret Manager, Cloud Text-to-Speech · Playwright + Docker for the bot · Vitest.

## Quick start (zero external services)

```bash
npm install --legacy-peer-deps      # (legacy peers: next-auth ↔ react 18 resolver quirk)
cp .env.example .env                # then set NEXTAUTH_SECRET, ENCRYPTION_KEY (see comments in the file)
createdb actionflow                 # or: docker compose up -d postgres  (and use the DATABASE_URL in .env.example)
npx prisma db push
npm run dev                         # http://localhost:3000
```

Create a real account at `/signup` (email + password, or Google/Microsoft when configured), then follow the onboarding wizard. Optional: `npm run db:seed` loads a sample workspace, and `ENABLE_DEMO_LOGIN=true` adds a dev-only demo login.

With no API keys the app still runs end-to-end:

| Missing key | Behaviour |
|---|---|
| `ANTHROPIC_API_KEY` / `SARVAM_API_KEY` | A cheap heuristic extractor is used (low confidence) so you can click through the flow |
| `INNGEST_EVENT_KEY` | Background events run in-process (`lib/jobs.ts`); cron sweeps are triggered via `/api/cron/*` |
| `RESEND_API_KEY` | Emails are logged to the server console |

```bash
npm test            # 440+ unit tests: extraction, dates, adapters, voice safety (confirmation tokens, undo), ledger rules, bot name matching, transcript merge
npm run typecheck
npm run build
```

> **Credentials:** see [SETUP-CREDENTIALS.md](./SETUP-CREDENTIALS.md) for exactly which sign-in and integration keys you need, how long each takes and where to get them.

### Voice assistant on Vertex AI (Google Cloud)

The voice assistant uses Gemini Live on Vertex AI when `GOOGLE_CLOUD_PROJECT` and `VERTEX_LIVE_RELAY_URL` are set (see `.env.example`). A small relay holds the Google Cloud credentials; the browser only gets a signed 2-minute ticket.

- **Local:** `npm run live-relay` (needs `GOOGLE_APPLICATION_CREDENTIALS` pointing at a service-account key with `roles/aiplatform.user`), then `VERTEX_LIVE_RELAY_URL=ws://localhost:8787`.
- **Cloud Run:** `PROJECT=my-project APP_ORIGIN=https://your-app.example.com deploy/relay/deploy.sh`. It enables the APIs, creates a Vertex-only service account, stores the ticket secret in Secret Manager, deploys, and prints the `VERTEX_LIVE_RELAY_URL` to add to the app.
- Set `GEMINI_LIVE_BACKEND="studio"` to go back to the AI Studio key.

## SEO / AEO
The product name and positioning live in `src/lib/brand.ts` (change `BRAND.name` to rebrand everything). Marketing pages ship per-page metadata, canonical URLs, Open Graph, and JSON-LD (Organization, WebSite, SoftwareApplication with offers, FAQPage, Article, HowTo, BreadcrumbList). `/llms.txt` and `/llms-full.txt` give AI assistants a clean map and full text; `robots.txt` welcomes search and AI crawlers on public pages only; `/sitemap.xml` covers guides and per-integration pages. Content lives in `src/lib/content/*` (FAQ, guides, integrations) so the visible page and structured data always match.

## How the AI connects

**Providers.** AI is **Claude** (Anthropic, `ANTHROPIC_API_KEY`, default `claude-opus-5-5`, override with `CLAUDE_MODEL`) and/or **Sarvam** (`SARVAM_API_KEY`, `sarvam-105b`). Claude is used when its key is set and Sarvam is the automatic fallback; `AI_PROVIDER=claude|sarvam` forces one. Replies are JSON validated by zod with one repair retry. Speech-to-text is **Sarvam** only (batch API with speaker diarization and auto language detection: Hindi, Hinglish, English and 20+ more). No other AI or speech vendor is used.

1. Set `ANTHROPIC_API_KEY` (or `SARVAM_API_KEY`) in `.env`. Settings → *AI & services* shows which model is connected and this month's token use.
2. When a transcript arrives, `lib/pipeline.ts` calls `extractFromTranscript` once: a JSON reply validated by zod (one repair retry), then owners are matched to members and dates resolved in code.
3. Audio files go to Sarvam; bot meetings are recorded by the self-hosted worker and also transcribed by Sarvam. Both just produce a transcript for step 2.

**Token budget:** one LLM call per meeting. Filler turns are dropped and same-speaker turns merged (~25-45% fewer input tokens), the prompt is ~250 tokens, output is capped at 2,500 tokens, very long meetings are trimmed to commitment-bearing turns, and results are cached by transcript hash so re-processing costs nothing. Owner matching, date resolution, reminders, digests, agendas and reports use no AI at all.

## Developer platform (API, webhooks, MCP)

Everything is documented in-app at **`/docs`** (public) and managed at **Developers** in the sidebar.

- **REST API** `/api/v1/*`: tasks, meetings, decisions, members, summary. Bearer API keys (`af_…`, stored hashed, read or read+write scope, 120 req/min), cursor pagination, uniform errors, OpenAPI 3.1 at `/api/v1/openapi.json`. Submitting a transcript via `POST /meetings` runs the same extraction pipeline.
- **Webhooks**: `meeting.processed`, `task.created`, `task.updated`, `task.completed`, signed with `X-Webhook-Signature: t=…,v1=HMAC-SHA256(secret, "t.body")`, 3 attempts, auto-disable after 20 consecutive failures, SSRF-guarded URLs.
- **MCP server** `/api/mcp` (Streamable HTTP, stateless): 11 tools (summary, list/get/create/update/complete task, meetings, transcript ingestion, decision search, members). Same API keys; a read-only key gives a read-only assistant. Connect Claude Code, Claude Desktop, Cursor from the Developers page.

REST, MCP and webhooks all call the same service layer (`src/lib/service.ts`), so behaviour (validation, PM-tool sync, reminders, audit log) is identical everywhere. The docs page and OpenAPI spec are generated from the same endpoint/tool definitions (`lib/api-docs.ts`, `lib/mcp.ts`, `lib/docs-content.ts`), so they cannot drift from the code.

## How it fits together

```
src/
  app/                 Next.js routes
    (app)/             authenticated screens: dashboard, meetings, review, tasks, decisions, integrations, team, settings, billing, analytics, audit
    api/               REST handlers (zod-validated, role-checked, audit-logged)
    api/webhooks/      Jira/Asana/Trello/ClickUp/Notion/Linear/Monday, Recall, Stripe, Razorpay
    api/slack, api/whatsapp, api/t/[token]   button callbacks
    api/cron/[job]     reminders, digest, agenda, calendar, poll, weekly, retention
  lib/
    ai/                prompt, JSON schema (strict structured outputs), zod parsing, owner matching
    dates.ts           "Friday" / "next week" / "kal" → ISO date relative to the meeting
    integrations/      PMAdapter interface, 8 adapters, token store (encrypted + auto-refresh), two-way sync
    comms/             Slack, Teams, WhatsApp (Twilio), email (Resend), signed action links
    followup.ts        reminder planning + sweeps (working hours, quiet hours, time zones)
    bot/recall.ts      meeting bot + transcript ingestion
    billing.ts         Stripe/Razorpay + plan gating
  inngest/             Inngest functions (event handlers + cron)
prisma/schema.prisma   data model;  prisma/seed.ts  demo data
tests/                 vitest
```

**Pipeline:** upload/paste/bot → `Transcript` (encrypted) → `meeting/process` job → Claude / Sarvam extraction → decisions + tasks (`PENDING_REVIEW`, or auto-approved if enabled and confident) → Review screen → `task/approved` job → push to default PM tool + notify owner → webhooks/polling update status back → reminders stop when `DONE`.

**Adapter interface** (`src/lib/integrations/types.ts`): `createTask, updateTask, getTaskStatus, listProjects, listUsers, handleWebhook` (+ `authUrl/exchangeCode/refresh/registerWebhook`). Add a provider by implementing it and registering it in `registry.ts` and `catalog.ts`.

**Security:** OAuth tokens and transcripts are AES-256-GCM encrypted (`ENCRYPTION_KEY`); roles Admin/Member/Viewer enforced server-side; inbound webhooks verified by per-integration secret and/or provider signature; rate limiting on uploads/webhooks (in-memory — swap for Redis when running multiple instances); every mutation writes an `AuditLog`.

## Environment

All keys are listed and commented in [`.env.example`](./.env.example). Redirect URI pattern for every OAuth app:

`{APP_URL}/api/integrations/{provider}/callback` — providers: `jira, asana, trello, clickup, notion, linear, monday, sheets, slack, google-calendar, outlook-calendar`.
Sign-in redirect URIs: `{APP_URL}/api/auth/callback/google` and `/api/auth/callback/azure-ad`.

## OAuth / service setup

- **Google sign-in + Calendar + Sheets** — Google Cloud Console → OAuth consent screen → create *Web* client. Add redirect URIs for sign-in (`/api/auth/callback/google`), `google-calendar` and `sheets`. Enable the Calendar and Sheets APIs. Env: `GOOGLE_CLIENT_ID/SECRET`.
- **Microsoft sign-in + Outlook** — Entra ID → App registration (multi-tenant) → redirect URIs `/api/auth/callback/azure-ad` and `/api/integrations/outlook-calendar/callback`; API permissions `User.Read`, `Calendars.Read`, `offline_access`. Env: `AZURE_AD_*`.
- **Jira** — developer.atlassian.com → OAuth 2.0 (3LO) app; scopes `read:jira-work write:jira-work read:jira-user manage:jira-webhook offline_access`; callback `/api/integrations/jira/callback`. After connecting, pick the default project in Integrations; MeetFlow registers a dynamic webhook (needs a public `APP_URL`). Map assignees by email automatically or manually.
- **Notion** — notion.so/my-integrations → *Public* integration; redirect URI above. Share your tasks database with the integration. Database needs properties `Name` (title), `Status` (status or select), `Owner` (people), `Due` (date), `Priority` (select) — rename via **Field mapping**. For two-way sync, add a Notion webhook subscription pointing at the URL shown in Integrations (the polling cron heals missed events).
- **Asana** — app console → OAuth app; redirect URI above. Webhook is registered automatically when you select a project.
- **Trello** — trello.com/power-ups/admin → API key (`TRELLO_API_KEY`); add your app origin to *Allowed origins*. Connect, then choose a list (its board is remembered, enabling the webhook and member mapping).
- **ClickUp** — Settings → Apps → create app; redirect URI above. Pick a list; webhook auto-registers.
- **Linear** — Settings → API → OAuth application (`LINEAR_CLIENT_ID/SECRET`); webhooks signed with `LINEAR_WEBHOOK_SECRET`. Pick a team.
- **Monday.com** — developer center → OAuth app with `boards:read boards:write users:read webhooks:write`. Pick a board; board needs columns `person`, `status`, `date`, `priority` (override ids via Field mapping).
- **Google Sheets** — paste the spreadsheet ID as the “default project”; a `Tasks` tab is created. Sheets has no webhooks, so status is read by the hourly `poll` job.
- **Slack** — api.slack.com/apps → bot scopes `chat:write, chat:write.public, im:write, users:read, users:read.email, channels:read, groups:read`; **Interactivity Request URL** = `{APP_URL}/api/slack/interactions`; set `SLACK_SIGNING_SECRET`. Set the summary channel ID in Integrations.
- **Microsoft Teams** — create an *Incoming Webhook* (or Workflows “post to channel”) in the channel and paste the URL in Integrations. Incoming webhooks can't receive button callbacks, so the card buttons are signed links (Done / Snooze / Need help) that open a one-tap confirm page. True in-card callbacks need a Bot Framework bot (not included).
- **WhatsApp (Twilio)** — enable the WhatsApp sandbox/sender; set `TWILIO_*`; “When a message comes in” → `{APP_URL}/api/whatsapp/inbound`. Users add their number under **Settings → My profile**. Replies `1/2/3` (or tapping quick-reply buttons from a Content template, `TWILIO_WA_TEMPLATE_SID`) update the last task they were asked about. Gupshup can be swapped in by replacing `lib/comms/whatsapp.ts`.
- **Meeting bot** — two interchangeable providers (`BOT_PROVIDER` forces one). **Self-hosted (no vendor):** set `WORKER_SECRET`, then `docker compose --profile bot up -d --build bot-worker`; the worker (`./worker`, Playwright + Xvfb + PulseAudio + ffmpeg) joins Zoom/Meet/Teams as a named guest, records, transcribes with Deepgram or Whisper and posts the transcript back. See `worker/README.md` for limits (host must admit it; selectors need maintenance; Linux/Docker only). **Managed:** `RECALL_API_KEY`, `RECALL_REGION`, `RECALL_WEBHOOK_SECRET` and a Recall webhook to `{APP_URL}/api/webhooks/recall`. Both announce themselves by bot name and post the consent message in the meeting chat.
- **Sarvam speech-to-text** — `SARVAM_API_KEY` for audio uploads and bot recordings (diarization on, language auto-detected).
- **Email** — pick one. **SMTP (no vendor):** set `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`; works with Google Workspace/Gmail (create an *App Password*; the From address must be that mailbox), Zoho, cPanel, or any relay. **Resend:** `RESEND_API_KEY` + a verified domain (HTTP API, best deliverability, works where hosts block outbound SMTP ports). SMTP wins if both are set. Verify with Settings → *Send test email*. Some hosts (including some Railway plans) block outbound SMTP ports; if the test email times out, use Resend or an SMTP relay on an allowed port.
- **Stripe** — create two recurring per-seat prices (Pro $12, Business $25) → `STRIPE_PRICE_PRO/BUSINESS`; webhook `{APP_URL}/api/webhooks/stripe` for `checkout.session.completed`, `customer.subscription.updated|deleted`.
- **Razorpay** — create plans (Pro ₹799, Business ₹1999 per seat) → `RAZORPAY_PLAN_*`; webhook `{APP_URL}/api/webhooks/razorpay` with `subscription.*` events.

Calendar integrations are **workspace-level** (the admin who connects supplies the calendar). Turn the bot on per meeting under *Meetings → Upcoming*, or default-on in Settings.

## Background jobs

Choose **one** scheduler:
- **Vercel Cron** (default): `vercel.json` hits `/api/cron/{reminders,digest,agenda,calendar,poll,weekly,retention}`; set `CRON_SECRET` (Vercel sends it as a Bearer token).
- **Inngest**: set `INNGEST_EVENT_KEY`/`INNGEST_SIGNING_KEY`, sync `{APP_URL}/api/inngest` in the Inngest dashboard — event jobs (extraction, push, summaries) get retries and the same sweeps run on Inngest crons. Remove `vercel.json` crons if you use this.

Sweeps are idempotent (reminders dedupe on `(task, kind, key)`), so overlapping runs are safe. Rules: reminder 24 h before and on the due date; overdue nudge; organizer escalation after `escalateAfterHours`; only within each person's working hours, outside quiet hours, in their time zone; snoozed/done tasks are skipped; daily digest at the start of working hours; weekly promised-vs-kept report on Mondays.

## Deployment

**App → Vercel.** Import the repo, set all env vars, `APP_URL`/`NEXTAUTH_URL` to the production URL, and `ENABLE_DEMO_LOGIN=false` (it is also hard-disabled in production builds). Build command is `npm run build` (runs `prisma generate`). Run `npx prisma migrate deploy` against the production DB (`prisma migrate dev --name init` locally first; the repo uses `db push` for quick start).

**Database → Railway/Render/Neon Postgres.** Use the pooled connection string for serverless.

**Workers → Railway/Render (optional).** Vercel handles everything above via cron + Inngest. If you prefer a long-running worker (e.g. BullMQ), implement the `dispatch()` function in `src/lib/jobs.ts` against Redis and run the handlers from `src/lib/handlers.ts` in a Node process; the handler bodies are framework-free.

**Long uploads:** `/api/meetings` has `maxDuration = 300` (Vercel Pro). For very large recordings upload to object storage and transcribe via a worker instead.

## Known limitations / next steps

- SAML SSO (Business) isn't implemented — Google/Microsoft OAuth sign-in is. Add via NextAuth's SAML provider or an IdP like WorkOS.
- Seat counts sync to billing at checkout only; adjust the subscription quantity when members change.
- In-memory rate limiter is per-instance.
- Teams buttons are link-based (see above).

## Documentation

- [Architecture](docs/ARCHITECTURE.md) · [Voice assistant](docs/VOICE_ASSISTANT.md) · [Deployment on Cloud Run](docs/DEPLOYMENT.md)
- [Security policy](SECURITY.md) · [Security review](docs/SECURITY_AUDIT.md)
- [Contributing](CONTRIBUTING.md) · [Licences](docs/LICENSES.md) · [Third-party licences](THIRD_PARTY_LICENSES.md)

## License

[PolyForm Noncommercial 1.0.0](LICENSE) © 2026 Raushan Kumar.

Anyone may read, run, learn from and modify this code for **non-commercial** purposes (personal use, research, education, evaluation, hackathons). **You may not use it to build, run or sell your own product or service.** For commercial use, contact the author for a separate licence. This is a source-available licence, not an OSI open-source licence.
