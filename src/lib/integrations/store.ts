import type { Integration, Prisma } from "@prisma/client";
import { db } from "../db";
import { decryptJson, encryptJson } from "../crypto";
import type { AdapterCtx, PMAdapter, Tokens } from "./types";

export function readTokens(i: Integration): Tokens | null {
  return i.tokensEnc ? decryptJson<Tokens>(i.tokensEnc) : null;
}

export async function saveIntegration(
  workspaceId: string,
  provider: string,
  kind: "PM" | "COMMS" | "CALENDAR",
  tokens: Tokens | null,
  config: Record<string, unknown> = {},
) {
  const tokensEnc = tokens ? encryptJson(tokens) : null;
  const existing = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider } } });
  const merged = { ...((existing?.config as object) ?? {}), ...config } as Prisma.InputJsonObject;
  if (kind === "PM" && !(merged as any).webhookSecret) (merged as any).webhookSecret = crypto.randomUUID().replace(/-/g, "");
  const hasDefault = await db.integration.count({ where: { workspaceId, kind: "PM", isDefault: true } });
  return db.integration.upsert({
    where: { workspaceId_provider: { workspaceId, provider } },
    update: { tokensEnc, config: merged },
    create: { workspaceId, provider, kind, tokensEnc, config: merged, isDefault: kind === "PM" && hasDefault === 0 },
  });
}

/** Decrypt tokens, refresh when within 60s of expiry (persisting the new set), return an adapter ctx. */
export async function adapterCtx(i: Integration, adapter: PMAdapter, f: typeof fetch = fetch): Promise<AdapterCtx> {
  let tokens = readTokens(i);
  if (!tokens) throw new Error(`${i.provider} is not connected`);
  if (tokens.expiresAt && tokens.expiresAt - Date.now() < 60_000 && adapter.refresh) {
    tokens = { ...tokens, ...(await adapter.refresh(tokens, f)) };
    await db.integration.update({ where: { id: i.id }, data: { tokensEnc: encryptJson(tokens) } });
  }
  return { tokens, config: (i.config as Record<string, any>) ?? {}, fetch: f };
}
