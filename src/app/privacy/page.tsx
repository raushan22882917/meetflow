export const dynamic = "force-dynamic";
import { pageMeta } from "@/lib/seo";
import { COMPANY, LegalPage, SUPPORT } from "@/components/site/legal";

export const metadata = pageMeta({ title: "Privacy Policy", description: "How MeetFlow collects, uses, secures and deletes personal data, including meeting transcripts, and your rights under GDPR and India's DPDP Act.", path: "/privacy" });

export default function Privacy() {
  const c = COMPANY();
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <p>{c} ("we") provides MeetFlow, which turns meeting transcripts into tracked tasks. This policy explains what we collect, why, who processes it, and your rights (including under the GDPR and India's Digital Personal Data Protection Act, 2023).</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Account data:</b> name, email, password hash (never the password), time zone, optional phone number for WhatsApp reminders.</li>
        <li><b>Meeting data you provide:</b> transcripts, uploaded audio, bot recordings, and the summaries, decisions and tasks derived from them. Audio recorded by the meeting bot is deleted after transcription.</li>
        <li><b>Integration data:</b> OAuth tokens for the tools you connect (encrypted at rest), and the task data we send to and receive from them.</li>
        <li><b>Usage and security logs:</b> audit logs of changes in your workspace, request logs, and rate-limit counters.</li>
        <li><b>Cookies:</b> only essential cookies to keep you signed in. We do not use advertising or cross-site tracking cookies.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>To provide the service you asked for: extract action items, sync them to your tools, send reminders, and secure your account. We do not sell personal data and do not use your meeting content to train models.</p>
      <h2>Recording and consent</h2>
      <p>The meeting bot announces itself by name and posts a recording notice in the meeting chat. <b>You are responsible for having the right to record</b> (including consent of participants where the law requires it) before using the bot or uploading recordings.</p>
      <h2>Who processes your data (sub-processors)</h2>
      <p>Depending on what you enable: hosting and database (Google Cloud, and DigitalOcean for some deployments), AI extraction and the voice assistant (Google Gemini on Vertex AI, Anthropic Claude and/or Sarvam AI), speech-to-text (Sarvam AI), meeting bot (self-hosted), email (SMTP), messaging (Slack, Microsoft Teams, Twilio/WhatsApp, Discord, Google Chat, Telegram), payments (Stripe, Razorpay), and the project tools you connect. Transcript text is sent to the AI and speech providers you configure so they can return results.</p>
      <h2>Google user data</h2>
      <p>If you connect your Google account, we access Google data only to provide the features you turn on, and only for the account that granted access: <b>Calendar</b> (read availability and events, and create, move or cancel meetings you ask for), <b>Drive</b> (only the files you choose in Google&apos;s file picker, added to your knowledge base; we cannot see the rest of your Drive), <b>Gmail</b> (send only: meeting recaps and notifications you confirm; we cannot read your email) and <b>Sheets</b> (write to a spreadsheet you choose). Signing in with Google uses only your name, email address and profile picture.</p>
      <p>MeetFlow&apos;s use and transfer of information received from Google APIs to any other app adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements. We do not sell Google user data, do not use it for advertising, do not use it to train generalised AI models, and do not allow humans to read it except with your consent, for security, or to comply with law. Access tokens are encrypted at rest. You can disconnect Google at any time in <b>Settings → Integrations</b>, which deletes the stored tokens, and you can also revoke access at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</p>
      <h2>Security</h2>
      <p>Transcripts and integration tokens are encrypted at rest (AES-256-GCM); passwords are hashed with scrypt; traffic uses TLS; access is role-based; API keys are stored hashed. No system is perfectly secure; report issues to {SUPPORT()}.</p>
      <h2>Retention and deletion</h2>
      <p>Workspace admins can delete transcripts or entire meetings at any time and (on Team Pro) set automatic retention. You can export your data and delete your account from <b>Settings → Account</b>. On deletion we remove your account and personal data; some records may persist in backups for up to 30 days and in audit logs where required.</p>
      <h2>Your rights</h2>
      <p>You can access, correct, export and delete your data, withdraw consent, and object to or restrict processing. Under the DPDP Act you may also nominate a representative and seek grievance redressal. Contact {SUPPORT()}; we respond within 30 days. You may also complain to your data-protection authority.</p>
      <h2>International transfers</h2>
      <p>Our providers may process data outside your country. Where required we rely on appropriate safeguards such as standard contractual clauses.</p>
      <h2>Children</h2>
      <p>MeetFlow is for business use and not directed at children under 16.</p>
      <h2>Changes and contact</h2>
      <p>We will notify you of material changes. Questions or requests: {SUPPORT()}.</p>
    </LegalPage>
  );
}
