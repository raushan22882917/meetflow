import { Resend } from "resend";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Email transport, first configured wins:
 *  1. SMTP  (SMTP_HOST…): any mailbox you own — Google Workspace/Gmail app password, Zoho, cPanel, a relay. No third-party vendor.
 *  2. Resend (RESEND_API_KEY): HTTP API, easiest deliverability, works where outbound SMTP ports are blocked.
 *  3. Neither: logged to the console (dev).
 * Use EMAIL_FROM="Notemaker <you@yourdomain.com>"; with Gmail the From address must be that account.
 */
let resend: Resend | null = null;
let smtp: Transporter | null = null;

export const emailTransport = (): "smtp" | "resend" | null => (process.env.SMTP_HOST ? "smtp" : process.env.RESEND_API_KEY ? "resend" : null);

export function smtpTransporter(): Transporter {
  return (smtp ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : Number(process.env.SMTP_PORT) === 465, // 465 = implicit TLS, 587 = STARTTLS
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  }));
}

const from = () => process.env.EMAIL_FROM ?? process.env.SMTP_USER ?? "Notemaker <noreply@example.com>";
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<br\s*\/?>|<\/p>|<\/h\d>|<\/li>/g, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim();

export async function sendEmail(to: string, subject: string, html: string) {
  const t = emailTransport();
  if (t === "smtp") return smtpTransporter().sendMail({ from: from(), to, subject, html, text: textOf(html) });
  if (t === "resend") {
    resend ??= new Resend(process.env.RESEND_API_KEY);
    const r = await resend.emails.send({ from: from(), to, subject, html });
    if (r.error) throw new Error(`Resend: ${r.error.message}`);
    return r;
  }
  // Dev convenience: show links (verify / reset / action buttons) so flows can be tested without an email provider.
  console.log(`[email:dev] to=${to} subject=${subject}`, html.match(/https?:\/\/[^\s"<]+/g)?.slice(0, 3) ?? "");
  return { dev: true };
}

/** Send email via connected Google Workspace Gmail API if available, otherwise fall back to SMTP/Resend. */
export async function sendWorkspaceEmail(workspaceId: string, to: string, subject: string, html: string) {
  const { hasGoogleWorkspace, sendGmail } = await import("../google-workspace");
  if (await hasGoogleWorkspace(workspaceId)) {
    return sendGmail(workspaceId, to, subject, html);
  }
  return sendEmail(to, subject, html);
}
