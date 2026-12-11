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
