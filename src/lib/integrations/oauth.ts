import type { FetchFn, Tokens } from "./types";
import { pmAdapters } from "./registry";
import { commsOAuth } from "../comms/oauth";

export type OAuthProvider = {
  kind: "PM" | "COMMS" | "CALENDAR";
  authUrl(state: string, redirectUri: string, opts?: { write?: boolean }): string;
  exchangeCode(params: URLSearchParams, redirectUri: string, f?: FetchFn): Promise<{ tokens: Tokens; config?: Record<string, any> }>;
};

export function getOAuthProvider(p: string): OAuthProvider | null {
  const pm = pmAdapters[p];
  if (pm) return { kind: "PM", authUrl: pm.authUrl, exchangeCode: pm.exchangeCode };
  return commsOAuth[p] ?? null;
}
