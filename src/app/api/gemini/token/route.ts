import { GoogleGenAI } from "@google/genai";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { geminiKey, geminiLiveModel } from "@/lib/ai/gemini";
import { buildLiveConfig } from "@/lib/gemini/live-config";
import { signLiveTicket, vertexLiveEnabled, vertexLiveModel, vertexRelayUrl } from "@/lib/gemini/vertex";

export const POST = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  // Each session costs money on Gemini Live, so cap how fast one person can open them.
  if (!rateLimit(`gemini-token:${ctx.user.id}`, 10, 10 * 60_000)) throw new HttpError(429, "Too many voice sessions. Wait a few minutes and try again.");

  // Vertex AI (Google Cloud): the browser connects to our relay with a signed ticket; the relay holds the credentials.
  if (vertexLiveEnabled()) {
    const model = vertexLiveModel();
    const session = await db.geminiSession.create({
      data: { workspaceId: ctx.workspace.id, userId: ctx.user.id, model, status: "active" },
    });
    return {
      backend: "vertex" as const,
      baseUrl: `${vertexRelayUrl()}/${signLiveTicket(session.id)}`,
      model,
      sessionId: session.id,
      config: buildLiveConfig(),
    };
  }

  const apiKey = geminiKey();
  if (!apiKey) throw new HttpError(501, "GEMINI_API_KEY is not configured in .env");

  const model = geminiLiveModel();
  const config = buildLiveConfig();
  const alphaClient = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1alpha" } });

  const expireTime = new Date(Date.now() + 30 * 60_000).toISOString();
  const newSessionExpireTime = new Date(Date.now() + 2 * 60_000).toISOString();

  const token = await alphaClient.authTokens.create({
    config: {
      uses: 1,
      expireTime,
      newSessionExpireTime,
      liveConnectConstraints: { model, config },
    },
  });

  const session = await db.geminiSession.create({
    data: {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      model,
      status: "active",
    },
  });

  return {
    backend: "studio" as const,
    token: token.name,
    model,
    sessionId: session.id,
    config,
  };
});
