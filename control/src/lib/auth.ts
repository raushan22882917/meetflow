import "server-only";
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, type UnsafeUnwrappedCookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE = "ctl_session";
const TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ random characters).");
  return s;
}
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

/** ADMIN_PASSWORD_HASH is "scrypt:<salt b64>:<hash b64>", made with `npm run hash-password`. (":" not "$", because env loaders expand "$…".) */
export function checkPassword(email: string, password: string): boolean {
  const want = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const stored = process.env.ADMIN_PASSWORD_HASH ?? "";
  const [algo, salt, hash] = stored.split(":");
  if (!want || algo !== "scrypt" || !salt || !hash) return false;
  const got = scryptSync(password, Buffer.from(salt, "base64"), 64);
  const exp = Buffer.from(hash, "base64");
  const emailOk = email.trim().toLowerCase() === want;
  return got.length === exp.length && timingSafeEqual(got, exp) && emailOk;
}

export function createSession(email: string) {
  const payload = Buffer.from(JSON.stringify({ e: email.toLowerCase(), x: Date.now() + TTL_MS })).toString("base64url");
  const secure = process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1";
  (/* @next-codemod-error Await this API and update its callers; remove the temporary UnsafeUnwrappedCookies cast after repairing the migration. */
  cookies() as unknown as UnsafeUnwrappedCookies).set(COOKIE, `${payload}.${sign(payload)}`, { httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: TTL_MS / 1000 });
}
export const endSession = () => (/* @next-codemod-error Await this API and update its callers; remove the temporary UnsafeUnwrappedCookies cast after repairing the migration. */
cookies() as unknown as UnsafeUnwrappedCookies).delete(COOKIE);

export function currentAdmin(): string | null {
  const v = (/* @next-codemod-error Await this API and update its callers; remove the temporary UnsafeUnwrappedCookies cast after repairing the migration. */
  cookies() as unknown as UnsafeUnwrappedCookies).get(COOKIE)?.value;
  if (!v) return null;
  const [payload, mac] = v.split(".");
  if (!payload || !mac) return null;
  const exp = sign(payload);
  if (mac.length !== exp.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(exp))) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof x === "number" && x > Date.now() ? String(e) : null;
  } catch {
    return null;
  }
}

/** Every protected page and every write calls this first. */
export function requireAdmin(): string {
  const a = currentAdmin();
  if (!a) redirect("/login");
  return a;
}

/* Simple in-memory login throttle: 5 tries per 15 minutes per IP. */
const tries = new Map<string, { n: number; until: number }>();
export function throttle(ip: string): boolean {
  const now = Date.now();
  const t = tries.get(ip);
  if (!t || t.until < now) { tries.set(ip, { n: 1, until: now + 15 * 60_000 }); return true; }
  t.n++;
  return t.n <= 5;
}
