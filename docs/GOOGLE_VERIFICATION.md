# Google OAuth verification: scope justifications

Use this when submitting MeetFlow for verification in **Google Auth Platform → Verification centre**. Paste each justification into the matching scope field, and record the demo video described at the end.

**App:** MeetFlow · https://meetflow.autobot360.com
**Privacy policy:** https://meetflow.autobot360.com/privacy · **Terms:** https://meetflow.autobot360.com/terms
**Authorised domain:** autobot360.com · **Support/developer email:** raushan22882917@gmail.com

## App description (paste in "App information")

MeetFlow records and transcribes a team's meetings, extracts decisions and action items, and sends them to the team's task tools. A voice assistant lets users schedule meetings, search past meetings and create tasks by speaking. Users connect their own Google account to let MeetFlow read their calendar, schedule meetings, read selected documents into a knowledge base, and email meeting summaries. Every Google connection is optional, started by the user, and can be disconnected at any time in Settings → Integrations.

## Scopes requested at sign-in
Sign-in requests only `openid`, `email` and `profile` (non-sensitive). No verification is needed for these.

## Sensitive scopes (requested only when a user clicks Connect)

Each is requested separately, on a screen that names what it is for. We use the tokens only for the user who granted them, inside their own workspace.

### 1. `https://www.googleapis.com/auth/calendar.events`
**Why we need it:** Users create, reschedule and cancel meetings by voice or from the Meetings page. MeetFlow must create the calendar event with a Google Meet link, invite attendees, move it to a new time, and delete it on cancellation. It also adds the MeetFlow recording bot to events the user chooses.
**What we do not do:** we do not read or change events the user did not ask us to touch, and we do not create events without an explicit on-screen or spoken confirmation (the user hears or reads the title, time and attendees first).
**Why a narrower scope is not enough:** `calendar.events.readonly` cannot create or edit events; creating and rescheduling meetings is the core feature.

### 2. `https://www.googleapis.com/auth/calendar.readonly`
**Why we need it:** To check availability before booking. MeetFlow reads free/busy for the user and invited colleagues, detects conflicts, and proposes alternative time slots. It also lists upcoming events so the user can pick one for the recording bot.
**What we do not do:** we do not copy calendar contents into other products, share them, or use them for advertising.
**Why a narrower scope is not enough:** free/busy and the event list are needed to avoid double-booking and to suggest free slots; there is no narrower scope that reads availability.

### 3. `https://www.googleapis.com/auth/drive.readonly`
**Why we need it:** Users choose Google Docs, PDFs, Word and text files from their Drive and sync them into the workspace knowledge base. The voice assistant and search then use those documents to prepare briefings and answer questions about past decisions.
**What we do not do:** we only read files the user picks in MeetFlow's file list; we never write, delete or share files, and we do not scan the rest of the Drive in the background.
**Why a narrower scope is not enough:** `drive.file` only covers files created by the app or chosen through Google's file picker. MeetFlow shows its own searchable list of the user's documents, which needs read access to file metadata and content.

### 4. `https://www.googleapis.com/auth/gmail.send`
**Why we need it:** To send meeting recaps, task reminders and approved notifications from the user's own address, so recipients recognise the sender. An email is only sent after the user confirms the recipient and message (by voice read-back or on screen), or when they turn on automatic recap emails for a meeting.
**What we do not do:** we cannot read, list, search or delete email. `gmail.send` allows sending only.
**Why a narrower scope is not enough:** `gmail.send` is already the narrowest Gmail scope that allows sending.

### 5. `https://www.googleapis.com/auth/spreadsheets` (Google Sheets integration)
**Why we need it:** Users can export meeting action items to a Google Sheet that they choose, and keep it updated as tasks change.
**What we do not do:** we only write to the spreadsheet the user selects; we do not read or modify other spreadsheets.
**Why a narrower scope is not enough:** `drive.file` does not cover a sheet the user already owns and picks inside MeetFlow. If you prefer the narrower option, we can switch to `drive.file` with the Google file picker; tell us if reviewers ask for it.

## Important: `drive.readonly` is a *restricted* scope

Google classes `drive.readonly` as **restricted**, not just sensitive. Restricted scopes need the normal verification **plus an annual third-party security assessment (CASA)**, which is paid and slow. The other four scopes (Calendar events, Calendar read-only, Gmail send, Sheets) are *sensitive* and need verification only.

Options before you submit:
1. **Keep `drive.readonly`** and plan for the CASA assessment (weeks, paid).
2. **Switch Drive to `drive.file`** with the Google Picker, so users choose the files to share. It is not restricted, so no CASA. This is a code change in `src/lib/google-workspace.ts` and `src/lib/comms/oauth.ts`.
3. **Drop Drive from this submission** and ship Calendar, Gmail send and Sheets first.

Until one is chosen, submit only after deciding, because the scopes are reviewed together.

## Limited Use disclosure (paste where Google asks about data handling)

MeetFlow's use and transfer of information received from Google APIs adheres to the **Google API Services User Data Policy, including the Limited Use requirements.** Specifically:
- Google user data is used only to provide the user-facing features described above.
- It is not transferred to others except as needed to provide those features, to comply with law, or as part of a merger, and never sold.
- It is not used for advertising, and it is not used to train generalised AI models.
- Humans do not read it, except with the user's consent, for security, or to comply with law.
- Access tokens and refresh tokens are encrypted at rest. Users can disconnect at any time, which deletes the stored tokens.

Make sure the privacy policy at `/privacy` states the same, including a "Google user data" section that names these features and the Limited Use commitment. **Check this before submitting**, because reviewers compare the two.

## Demo video checklist

Record one video (screen and voice, unlisted on YouTube, 3 to 5 minutes, English). Show, in this order:
1. The consent screen URL in the address bar, with the OAuth client ID visible (`478442798258-nari1qbmmqoqcgm2cjm0m8bs0jt9qt25.apps.googleusercontent.com`), and the app name "MeetFlow".
2. Settings → Integrations → **Connect Google Calendar**: the full consent screen, then approval.
3. Booking a meeting by voice: spoken request, read-back and confirmation, then the event appearing in Google Calendar with a Meet link. Then reschedule and cancel it.
4. A free/busy conflict being found and alternative times offered (`calendar.readonly`).
5. **Connect Google Workspace**: consent screen, then the Drive document list, picking one, and using it in an answer in the voice assistant or search (`drive.readonly`).
6. Sending a recap or notification email after confirmation, and the email arriving (`gmail.send`).
7. Exporting action items to a chosen Google Sheet (`spreadsheets`).
8. Disconnecting an integration to show tokens are removed.

## Before you submit
- [ ] Privacy policy includes the Google user data and Limited Use text above.
- [ ] Home page, privacy and terms are public and on `autobot360.com`.
- [ ] Data access page in Google Auth Platform lists exactly the scopes above (and no `documents.readonly`, which MeetFlow no longer requests).
- [ ] The video shows every scope in use, with the consent screen visible.
- [ ] A test account is not required, but if reviewers ask, create a throwaway Google account and share its login in the form's private field. Never put passwords in this file.
- [ ] Expect questions by email within days. Reply from `raushan22882917@gmail.com`.
