import { randomBytes, scrypt as _scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `s1$${salt.toString("base64url")}$${(await scrypt(pw, salt, 64)).toString("base64url")}`;
}

export async function verifyPassword(pw: string, stored: string | null | undefined) {
  const [v, salt, hash] = (stored ?? "").split("$");
  if (v !== "s1" || !salt || !hash) return false;
  const exp = Buffer.from(hash, "base64url");
  const got = await scrypt(pw, Buffer.from(salt, "base64url"), 64);
  return exp.length === got.length && timingSafeEqual(exp, got);
}
