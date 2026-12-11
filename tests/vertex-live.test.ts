import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { signLiveTicket, verifyLiveTicket, vertexLiveEnabled, vertexLiveWsUrl, vertexModelPath } from "../src/lib/gemini/vertex";

const saved = { ...process.env };
beforeEach(() => { process.env.NEXTAUTH_SECRET = "test-secret"; });
afterEach(() => { process.env = { ...saved }; });

describe("vertex live", () => {
  it("accepts a fresh ticket and returns the session id", () => {
    expect(verifyLiveTicket(signLiveTicket("sess1"))?.sid).toBe("sess1");
  });
  it("rejects expired, tampered and wrong-secret tickets", () => {
    const t = signLiveTicket("sess1", 1000, 0);
    expect(verifyLiveTicket(t, 5000)).toBeNull();
    const fresh = signLiveTicket("sess1");
    const [body, mac] = fresh.split(".");
    const forged = Buffer.from(JSON.stringify({ sid: "other", exp: Date.now() + 60_000 })).toString("base64url");
    expect(verifyLiveTicket(`${forged}.${mac}`)).toBeNull();
    expect(body).not.toBe(forged);
    process.env.NEXTAUTH_SECRET = "other";
    expect(verifyLiveTicket(fresh)).toBeNull();
    expect(verifyLiveTicket("garbage")).toBeNull();
  });
  it("builds Vertex resource names and endpoints", () => {
    expect(vertexModelPath("gemini-live-2.5-flash-native-audio", "p1", "us-central1")).toBe("projects/p1/locations/us-central1/publishers/google/models/gemini-live-2.5-flash-native-audio");
    expect(vertexModelPath("projects/x/locations/y/publishers/google/models/z")).toBe("projects/x/locations/y/publishers/google/models/z");
    expect(vertexLiveWsUrl("us-central1")).toBe("wss://us-central1-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent");
    expect(vertexLiveWsUrl("global")).toContain("wss://aiplatform.googleapis.com/");
  });
  it("is on only with a project and relay URL, and can be forced off", () => {
    delete process.env.GOOGLE_CLOUD_PROJECT; delete process.env.VERTEX_PROJECT; delete process.env.VERTEX_LIVE_RELAY_URL; delete process.env.GEMINI_LIVE_BACKEND;
    expect(vertexLiveEnabled()).toBe(false);
    process.env.GOOGLE_CLOUD_PROJECT = "p1"; process.env.VERTEX_LIVE_RELAY_URL = "wss://live.example.com";
    expect(vertexLiveEnabled()).toBe(true);
    process.env.GEMINI_LIVE_BACKEND = "studio";
    expect(vertexLiveEnabled()).toBe(false);
  });
});
