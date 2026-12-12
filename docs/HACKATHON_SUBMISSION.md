# Hackathon submission text (matches the shipped product)

Revised wording for the Hack2skill idea form. Every claim below maps to code in this repository. Each field is within the 1024-character limit.

## What changed from the first submission

- Removed: Vertex AI Search, Gemini Enterprise, Firestore, Firebase (Auth, App Hosting), Cloud Functions, Cloud Tasks, Python/FastAPI, Cloud Monitoring dashboards. None are used.
- Now says what is built: Next.js/TypeScript, Cloud Run, Cloud SQL (PostgreSQL), NextAuth, Inngest, a Node relay to Gemini Live on Vertex AI, and Gemini embeddings for document search.
- Added what is real and strong: single-use server confirmation, admin approvals, workspace isolation, undo, duplicate checks, Hinglish support.
- Impact metrics are kept as targets we will measure, not results already achieved.

## What is your Idea about? (Explain your solution)

MeetFlow AI is a voice-first meeting coordination agent built on the Google Gemini Live API. Users schedule, reschedule and cancel meetings by talking naturally, in English, Hindi or Hinglish, and can interrupt or correct the agent mid-sentence. The agent checks the user's connected Google Calendar and invitees' free/busy time, applies working hours and time zones, and proposes the best common slots. It can search the team's uploaded documents and synced Google Drive files for context, and checks meeting policies before booking. Before any action it reads the details back and waits for a spoken yes. Only then does the server issue a single-use confirmation, and Google Calendar creates the event, invites participants and adds a Google Meet link. Every action is logged and can be undone.

_(796/1024 characters)_

## What problem are you trying to solve?

Meeting coordination is fragmented and slow. People switch between calendars, email and chat to find common availability, negotiate times, handle time zones and send invitations. That causes conflicts, double bookings, delayed decisions and wasted admin time. Calendar tools depend on manual clicks and rarely offer a natural voice experience, especially for Indian users who mix languages in one sentence. Teams also need an agent that works only within the permissions it has been given. MeetFlow AI gives teams a real-time voice agent that understands the request, finds a suitable slot, checks policy and duplicates, and acts only after explicit approval. Sensitive actions can require an admin to approve first.

_(716/1024 characters)_

## Technology Stack being used

AI: Google Gemini Live API (native audio) through a Vertex AI relay, Gemini 2.5 models, Gemini text embeddings for knowledge search, Google Gen AI SDK, optional Google Search grounding. Google Cloud: Cloud Run (app and relay), Cloud SQL for PostgreSQL, Secret Manager, Cloud IAM with least-privilege service accounts, Cloud Logging, Cloud Build, budget alerts. Google APIs: Calendar (events, free/busy, Meet links), Drive (read-only), Gmail (send-only), Google OAuth 2.0 sign-in. Application: Next.js 16 and React 19 with TypeScript, Prisma, NextAuth, Inngest for background jobs, Node.js voice relay with signed single-use tickets.

_(632/1024 characters)_

## Impact of your solution

MeetFlow AI cuts the time and effort of scheduling. Employees book meetings by speaking instead of moving between calendar, email and chat. Automatic free/busy checks, slot suggestions, conflict and duplicate checks reduce double bookings and back-and-forth. Document search gives the agent relevant company context while it coordinates. Safety is built in: spoken confirmation before every write, server-issued single-use confirmation tokens, admin approval for sensitive actions, workspace isolation, rate limits and an audit trail. Hindi, Hinglish and English support makes voice scheduling usable for more teams. We will measure impact through scheduling completion time, booking success rate, duplicate-event rate and user satisfaction.

_(741/1024 characters)_

## Challenge mapping: Voice-Driven Agentic Workflow Automation

**1. Target user and setting.** An MSME owner, dispatcher or field supervisor on a phone or laptop (shop counter, warehouse gate, delivery vehicle), speaking Hinglish in noisy surroundings. The same agent also joins their team calls as "Mishka" and answers aloud when addressed.

**2. Operational friction.** Updating a ledger, logging a delivery, a field visit or a claim is typed or written by hand after the fact: slow, error-prone, often forgotten. Meeting follow-ups (tasks, reminders) have the same problem.

**3. Action execution path (voice in, action out, voice back).**
1. Gemini Live (native audio, Vertex AI) hears the request: "Raju ko 40 boxes deliver kiye, 12000 rupaye."
2. It calls `log_ledger_entry` with the structured fields and an honest `heardConfidence`.
3. The server checks: incomplete (asks for the missing field), low confidence (asks the user to repeat), duplicate in the last 15 minutes, out of policy (over ₹50,000 or 500 units needs a second admin's approval).
4. It returns a read-back summary and a signed one-use confirmation token. The agent reads it aloud; the write is rejected without the user's spoken yes and a valid token.
5. The entry is written to the ledger, journalled for undo (30 minutes), and confirmed back by voice. "Undo" voids it.
Other tools in the same loop: meetings, calendar conflicts and common slots, tasks, notifications, knowledge search, approvals (14 tools plus the ledger pair). Every step shows on the **Voice ledger** page, the **Voice approvals** page and the audit log.

**4. Capability checklist.**

| Requirement | Where |
|---|---|
| Native audio-to-audio, sub-second turn-taking, interruptions | Gemini Live on Vertex AI; barge-in handled in the web assistant and the meeting bot |
| Hinglish / code-switched speech | System instruction replies in the user's mix; tested live in Hinglish calls |
| Tool and API calling, multi-step | 16 tools, e.g. check calendars, find slots, create the meeting, send the bot, notify |
| Exceptions | incomplete, low confidence, duplicate, calendar conflict, past time, out of policy |
| Human in the loop | second-person approval for out-of-policy actions; bot raises its hand and asks permission before speaking unprompted |
| Transaction safety | spoken read-back + one-use signed token + undo window (enforced in `confirmGate`, not just prompted) |
| Workflow visibility | Voice ledger timeline, Voice approvals, Activity, audit log, live latency counter |
| Field resilience | RMS gating, wake-word gating, `heardConfidence` self-report, never guesses numbers |

**5. Commercial viability (a model, not a measurement: replace the inputs with your own).**

Cost per voice transaction = voice minutes × Gemini Live rate + read-back speech + storage.
- A ledger entry takes about 25-40 seconds of conversation including read-back and confirmation (measured in tests: first audio about 1.5-2 s after the user stops speaking).
- Let `R` be the current Gemini Live audio price per minute on Vertex AI (check the published price list; it changes) and `V` the minutes per entry (about 0.6). Cost per entry ≈ `R × V`. At any plausible `R` this is a small fraction of a rupee to a few rupees, and the database write is negligible.
- Manual baseline: 1-2 minutes to write up and key in an entry plus a correction rate. With `W` the hourly cost of the person doing it (for example ₹150-300), manual cost per entry ≈ `W × (1.5 / 60)`, about ₹4-8. Saving per entry ≈ manual cost − `R × V`.
- At 100 entries a day for one shop the monthly saving is `100 × 30 × saving`. Meeting follow-ups add to this: the same agent turns a one-hour call into notes, decisions and approved tasks without a note-taker.
- Scale: the bot worker is a stateless container and Gemini Live sessions are per-call, so cost grows linearly with usage; the free launch period ends on 9 January 2027, after which Team Pro pricing covers the unit cost.

**6. Measured latency (live tests, 12 Dec 2026).** Clip-based pipeline: 8-10 s. Gemini Live over Vertex: first audio 1.5-2 s after the user stops speaking (best 1.45 s); varied up to 6 s at busy moments. See `docs/hackathon-proof/` for logs and screenshots (private).
