import { createHash, randomBytes } from "crypto";
import { db } from "./db";
import { sendEmail } from "./comms/email";

/** One-time tokens for email verification and password reset. Only the sha256 is stored; links carry the plaintext. */
export type TokenKind = "verify" | "reset";
const TTL = { verify: 48 * 3600_000, reset: 60 * 60_000 } as const;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const ident = (kind: TokenKind, email: string) => `${kind}:${email.toLowerCase()}`;

export async function createToken(kind: TokenKind, email: string) {
  const token = randomBytes(32).toString("base64url");
  await db.verificationToken.deleteMany({ where: { identifier: ident(kind, email) } }); // newest link wins
  await db.verificationToken.create({ data: { identifier: ident(kind, email), token: sha(token), expires: new Date(Date.now() + TTL[kind]) } });
  return token;
}

/** Returns true (and burns the token) if valid and unexpired. */
export async function consumeToken(kind: TokenKind, email: string, token: string) {
  const row = await db.verificationToken.findUnique({ where: { token: sha(token) } });
  if (!row || row.identifier !== ident(kind, email) || row.expires < new Date()) return false;
  await db.verificationToken.delete({ where: { token: row.token } }).catch(() => {});
  return true;
}

const shell = (body: string) => `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px"><div style="font-size:20px;font-weight:700;color:#171717;margin-bottom:16px">Promisely</div>${body}<p style="color:#6b7280;font-size:12px;margin-top:24px">If you didn't request this, you can ignore this email.</p></div>`;
const button = (href: string, label: string) => `<p><a href="${href}" style="display:inline-block;background:#171717;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${label}</a></p><p style="color:#6b7280;font-size:12px;word-break:break-all">Or paste this link: ${href}</p>`;

export async function sendVerifyEmail(email: string) {
  const t = await createToken("verify", email);
  const url = `${process.env.APP_URL}/api/account/verify?email=${encodeURIComponent(email)}&token=${t}`;
  await sendEmail(email, "Verify your Promisely email", shell(`<h2>Confirm your email</h2><p>Confirm this address to accept workspace invites and receive reminders.</p>${button(url, "Verify email")}`));
}

export async function sendResetEmail(email: string) {
  const t = await createToken("reset", email);
  const url = `${process.env.APP_URL}/reset?email=${encodeURIComponent(email)}&token=${t}`;
  await sendEmail(email, "Reset your Promisely password", shell(`<h2>Reset your password</h2><p>This link works for 1 hour.</p>${button(url, "Choose a new password")}`));
}
