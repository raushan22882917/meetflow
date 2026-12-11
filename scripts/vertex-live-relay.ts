/**
 * Relay between the browser and Gemini Live on Vertex AI.
 *
 *   npm run live-relay
 *
 * Browser → ws(s)://<relay>/<ticket>/ws/...  (ticket signed by /api/gemini/token)
 * Relay   → wss://<region>-aiplatform.googleapis.com/ws/...LlmBidiService/BidiGenerateContent
 *           with a Google Cloud access token from a service account / Application Default Credentials.
 *
 * Credentials: set GOOGLE_APPLICATION_CREDENTIALS to a service-account key file, or run on Google Cloud
 * (Cloud Run, GCE, GKE) where the attached service account is picked up. It needs roles/aiplatform.user.
 */
import { createServer } from "node:http";
import { GoogleAuth } from "google-auth-library";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import { verifyLiveTicket, vertexLiveModel, vertexLiveWsUrl, vertexLocation, vertexModelPath, vertexProject } from "../src/lib/gemini/vertex";

const PORT = Number(process.env.PORT || process.env.VERTEX_LIVE_RELAY_PORT || 8787);
const ALLOWED_ORIGINS = (process.env.VERTEX_LIVE_RELAY_ORIGINS || process.env.NEXTAUTH_URL || "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_CONNECTIONS = Number(process.env.VERTEX_LIVE_MAX_CONNECTIONS || 200);
const MAX_SESSION_MS = Number(process.env.VERTEX_LIVE_MAX_SESSION_MS || 30 * 60_000);
const usedTickets = new Map<string, number>(); // ticket -> expiry; a ticket opens one socket (per instance, best effort)
let active = 0;
const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });

const http = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, project: vertexProject(), location: vertexLocation(), model: vertexLiveModel() }));
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });

http.on("upgrade", (req, socket, head) => {
  const reject = (code: number, why: string) => {
    socket.write(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
  };
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.length && origin && !ALLOWED_ORIGINS.some((o) => origin === o || origin.startsWith(o.replace(/\/$/, "")))) return reject(403, "Forbidden");
  const ticket = (req.url || "").split("?")[0].split("/").filter(Boolean)[0] || "";
  const t = verifyLiveTicket(ticket);
  if (!t) return reject(401, "Unauthorized");
  const now = Date.now();
  for (const [k, exp] of usedTickets) if (exp < now) usedTickets.delete(k);
  if (usedTickets.has(ticket)) return reject(401, "Unauthorized");
  if (active >= MAX_CONNECTIONS) return reject(503, "Busy");
  usedTickets.set(ticket, t.exp);
  wss.handleUpgrade(req, socket, head, (client) => void bridge(client));
});

async function bridge(client: WebSocket) {
  active++;
  const cap = setTimeout(() => { try { client.close(1000, "Session time limit reached"); } catch {} }, MAX_SESSION_MS);
  client.once("close", () => { clearTimeout(cap); active--; });
  let upstream: WebSocket;
  try {
    const token = await auth.getAccessToken();
    if (!token) throw new Error("no access token");
    upstream = new WebSocket(vertexLiveWsUrl(), { headers: { Authorization: `Bearer ${token}` } });
  } catch (e) {
    console.error("[relay] google auth failed:", (e as Error).message);
    client.close(1011, "Google Cloud authentication failed on the relay");
    return;
  }

  const queued: { data: RawData; isBinary: boolean }[] = [];
  let setupSeen = false;

  /** The first frame is the session setup. Pin the model to the server's choice so a client cannot pick another. */
  const fromClient = (data: RawData, isBinary: boolean) => {
    let out = data;
    if (!setupSeen) {
      setupSeen = true;
      try {
        const msg = JSON.parse(data.toString());
        if (msg?.setup) {
          msg.setup.model = vertexModelPath();
          out = Buffer.from(JSON.stringify(msg));
        }
      } catch {}
    }
    if (upstream.readyState === WebSocket.OPEN) upstream.send(out, { binary: isBinary });
    else queued.push({ data: out, isBinary });
  };

  client.on("message", fromClient);
  upstream.on("open", () => {
    for (const q of queued.splice(0)) upstream.send(q.data, { binary: q.isBinary });
  });
  upstream.on("message", (data, isBinary) => {
    if (client.readyState === WebSocket.OPEN) client.send(data, { binary: isBinary });
  });

  const closeBoth = (code = 1000, reason = "") => {
    const safe = code === 1005 || code === 1006 || code < 1000 ? 1000 : code;
    try { client.close(safe, reason.slice(0, 120)); } catch {}
    try { upstream.close(safe, reason.slice(0, 120)); } catch {}
  };
  upstream.on("close", (code, reason) => closeBoth(code, reason.toString()));
  client.on("close", () => closeBoth());
  upstream.on("error", (e) => { console.error("[relay] upstream error:", e.message); closeBoth(1011, "Upstream error"); });
  client.on("error", () => closeBoth(1011, "Client error"));
}

http.listen(PORT, () => console.log(`[relay] Vertex Live relay on :${PORT} (project=${vertexProject() || "unset"}, location=${vertexLocation()}, model=${vertexLiveModel()})`));
