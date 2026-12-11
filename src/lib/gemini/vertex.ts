import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Gemini Live on Vertex AI (Google Cloud).
 *
 * A browser WebSocket cannot send an Authorization header, and Vertex has no ephemeral tokens.
 * So the browser talks to a small relay (scripts/vertex-live-relay.ts) that holds the Google Cloud
 * credentials (a service account or Application Default Credentials) and forwards frames to Vertex.
 * The browser only ever holds a signed, short-lived, single-purpose ticket.
 */

const env = (k: string) => process.env[k]?.trim() || "";

export const vertexProject = () => env("GOOGLE_CLOUD_PROJECT") || env("VERTEX_PROJECT");
export const vertexLocation = () => env("GOOGLE_CLOUD_LOCATION") || env("VERTEX_LOCATION") || "us-central1";
export const vertexLiveModel = () => env("VERTEX_LIVE_MODEL") || "gemini-live-2.5-flash-native-audio";
/** Public ws(s):// URL of the relay as the browser reaches it, e.g. wss://live.example.com or ws://localhost:8787. */
export const vertexRelayUrl = () => env("VERTEX_LIVE_RELAY_URL").replace(/\/+$/, "");

/** Vertex mode is on when a project and a relay URL are set and the switch is not turned off. */
export const vertexLiveEnabled = () => env("GEMINI_LIVE_BACKEND") !== "studio" && !!vertexProject() && !!vertexRelayUrl();

const ticketSecret = () => env("NEXTAUTH_SECRET") || env("ENCRYPTION_KEY");

const b64 = (s: Buffer | string) => Buffer.from(s).toString("base64url");
const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest();

export type LiveTicket = { sid: string; exp: number };

/** Signed ticket the browser puts in the relay URL. Expires quickly: it is only needed to open the socket. */
export function signLiveTicket(sid: string, ttlMs = 2 * 60_000, now = Date.now()): string {
  const secret = ticketSecret();
  if (!secret) throw new Error("NEXTAUTH_SECRET is required to sign Vertex Live tickets");
  const body = b64(JSON.stringify({ sid, exp: now + ttlMs } satisfies LiveTicket));
  return `${body}.${b64(sign(body, secret))}`;
}

export function verifyLiveTicket(ticket: string, now = Date.now()): LiveTicket | null {
  const secret = ticketSecret();
  if (!secret) return null;
  const [body, mac] = ticket.split(".");
  if (!body || !mac) return null;
  const expected = sign(body, secret);
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString()) as LiveTicket;
    return typeof t.sid === "string" && typeof t.exp === "number" && t.exp > now ? t : null;
  } catch {
    return null;
  }
}

/** Full Vertex resource name for a model id, which the Live setup message needs. */
export function vertexModelPath(model = vertexLiveModel(), project = vertexProject(), location = vertexLocation()) {
  if (model.startsWith("projects/")) return model;
  return `projects/${project}/locations/${location}/publishers/google/models/${model.replace(/^(publishers\/google\/)?models\//, "")}`;
}

/** Vertex Live WebSocket endpoint for a region. The "global" location has no regional host. */
export function vertexLiveWsUrl(location = vertexLocation()) {
  const host = location === "global" ? "aiplatform.googleapis.com" : `${location}-aiplatform.googleapis.com`;
  return `wss://${host}/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent`;
}
