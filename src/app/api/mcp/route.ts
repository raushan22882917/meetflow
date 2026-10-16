export const dynamic = "force-dynamic";
import { authenticateKey } from "@/lib/apikey";
import { handleRpc } from "@/lib/mcp";
import { HttpError } from "@/lib/rbac";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, x-api-key, mcp-protocol-version, mcp-session-id", "access-control-allow-methods": "POST, OPTIONS" };

/**
 * Remote MCP server (Streamable HTTP, stateless, JSON responses).
 * Auth: `Authorization: Bearer af_...` — the API key's workspace and scopes apply to every tool call.
 */
export async function POST(req: Request) {
  let c;
  try {
    c = await authenticateKey(req, "read");
  } catch (e) {
    const s = e instanceof HttpError ? e.status : 500;
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: e instanceof HttpError ? e.message : "Auth failed" } }, { status: s, headers: { ...CORS, "www-authenticate": 'Bearer realm="promisely"' } });
  }
  let body: any;
  try { body = await req.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: CORS }); }
  const batch = Array.isArray(body);
  const out = (await Promise.all((batch ? (body as unknown[]) : [body]).map((m: unknown) => handleRpc(m as never, c)))).filter((r: unknown) => r !== null);
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return Response.json(batch ? out : out[0], { headers: CORS });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
export const GET = () => new Response("This MCP endpoint accepts POST (Streamable HTTP, JSON responses).", { status: 405, headers: { allow: "POST, OPTIONS", ...CORS } });
