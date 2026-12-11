export const dynamic = "force-dynamic";
import { pageMeta } from "@/lib/seo";
import { COMPANY, LegalPage, SUPPORT } from "@/components/site/legal";

export const metadata = pageMeta({ title: "Terms of Service", description: "The terms for using MeetFlow: your responsibilities for recording consent, AI output, billing, data ownership and cancellation.", path: "/terms" });

export default function Terms() {
  const c = COMPANY();
  return (
    <LegalPage title="Terms of Service" updated="October 2026">
      <p>These terms govern your use of MeetFlow, provided by {c}. By creating an account you agree to them on behalf of yourself and your organization.</p>
      <h2>The service</h2>
      <p>MeetFlow extracts decisions and action items from meeting transcripts, syncs them to third-party tools and sends reminders. Features and limits depend on your plan (see Pricing).</p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>Keep your credentials and API keys secret; you are responsible for activity under your workspace.</li>
        <li><b>Recording:</b> obtain all consents and notices required by law and by meeting platforms before recording or uploading any meeting. Do not use the bot on meetings where recording is prohibited.</li>
        <li>Do not misuse the service: no unlawful content, no attempts to breach security, no automated abuse beyond published API limits, no use to harass or surveil people.</li>
        <li>Comply with the terms of the third-party platforms you connect (Zoom, Google, Microsoft, Slack, etc.).</li>
      </ul>
      <h2>AI output</h2>
      <p>Extraction uses AI and can be wrong or incomplete. Review tasks before relying on them; owner and deadline are flagged when uncertain. You are responsible for decisions you make using the output.</p>
      <h2>Your data</h2>
      <p>You own your content. You grant us a limited licence to process it solely to provide the service. See the Privacy Policy for how data is handled, retained and deleted.</p>
      <h2>Plans, billing and cancellation</h2>
      <p>Paid plans are billed per user per month via Stripe or Razorpay and renew until cancelled. Cancel any time from Billing; access continues until the end of the paid period. Fees are non-refundable except where required by law. We may change prices with 30 days' notice.</p>
      <h2>Availability and changes</h2>
      <p>We aim for high availability but do not guarantee uninterrupted service. We may modify or discontinue features with reasonable notice.</p>
      <h2>Disclaimer and liability</h2>
      <p>The service is provided "as is". To the maximum extent permitted by law, {c} is not liable for indirect or consequential damages, and total liability is limited to the fees you paid in the 12 months before the claim.</p>
      <h2>Termination</h2>
      <p>You may stop using the service and delete your account at any time. We may suspend accounts that violate these terms.</p>
      <h2>Governing law and contact</h2>
      <p>These terms are governed by the laws of the jurisdiction in which {c} is established. Contact: {SUPPORT()}.</p>
    </LegalPage>
  );
}
