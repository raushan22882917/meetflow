import { createHash, randomBytes } from "crypto";
import { db } from "./db";
import { HttpError } from "./rbac";
import { rateLimit } from "./ratelimit";
import type { Plan } from "@prisma/client";

export type Scope = "read" | "write";
export type KeyCtx = { workspaceId: string; plan: Plan; keyId: string; scopes: string[]; actorId: string | null };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** `af_` + 32 random bytes. Only the sha256 is stored; the plaintext is returned once at creation. */
export function generateKey() {
  const key = `af_${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, 11), hash: sha(key) };
}

export function bearer(req: Request) {
  const h = req.headers.get("authorization") ?? "";
  return /^Bearer /i.test(h) ? h.slice(7).trim() : req.headers.get("x-api-key");
}

/** Authenticate an API request. Throws HttpError 401/403/429. */
export async function authenticateKey(req: Request, need: Scope = "read"): Promise<KeyCtx> {
  const raw = bearer(req);
  if (!raw || !raw.startsWith("af_")) throw new HttpError(401, "Missing or malformed API key. Send `Authorization: Bearer af_...`");
  const k = await db.apiKey.findUnique({ where: { hash: sha(raw) }, include: { workspace: true } });
  if (!k || k.revokedAt) throw new HttpError(401, "Invalid or revoked API key");
  if (!rateLimit(`key:${k.id}`, 120, 60_000)) throw new HttpError(429, "Rate limit exceeded (120 requests/minute per key)");
  if (!k.scopes.includes(need) && !(need === "read" && k.scopes.includes("write"))) throw new HttpError(403, `This key lacks the "${need}" scope`);
  if (!k.lastUsedAt || Date.now() - k.lastUsedAt.getTime() > 60_000) db.apiKey.update({ where: { id: k.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return { workspaceId: k.workspaceId, plan: k.workspace.plan, keyId: k.id, scopes: k.scopes, actorId: k.createdById };
}
