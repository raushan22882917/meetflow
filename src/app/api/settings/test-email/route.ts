import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { emailTransport, sendEmail } from "@/lib/comms/email";
import { rateLimit } from "@/lib/ratelimit";

/** Admin: send a test email to yourself to verify SMTP/Resend settings. Surfaces the real error (auth failed, port blocked…). */
export const POST = handler(async () => {
  const ctx = await apiCtx("ADMIN");
  if (!ctx.user.email) throw new HttpError(400, "Your account has no email address");
  if (!emailTransport()) throw new HttpError(501, "Email isn't configured. Set SMTP_HOST (or RESEND_API_KEY).");
  if (!rateLimit(`testmail:${ctx.user.id}`, 5, 3600_000)) throw new HttpError(429, "Too many test emails");
  try {
    await sendEmail(ctx.user.email, "Promisely test email", "<p>✅ Email delivery works. You'll receive verification, reset, invite and reminder emails here.</p>");
  } catch (e) {
    throw new HttpError(502, `Sending failed: ${(e as Error).message.slice(0, 200)}`);
  }
  return { ok: true, to: ctx.user.email, via: emailTransport() };
});
