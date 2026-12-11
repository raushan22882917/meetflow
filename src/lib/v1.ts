import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { authenticateKey, type KeyCtx, type Scope } from "./apikey";
import { HttpError } from "./rbac";

const CODES: Record<number, string> = { 400: "invalid_request", 401: "unauthorized", 402: "plan_limit", 403: "forbidden", 404: "not_found", 409: "conflict", 422: "unprocessable", 429: "rate_limited" };

/** Public API wrapper: key auth + scope check + uniform JSON errors `{ error: { code, message } }`. */
export function v1<P = Record<string, string>>(scope: Scope, fn: (req: Request, c: KeyCtx, params: P) => Promise<unknown>, status = 200) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    const id = crypto.randomUUID();
    const headers = { "x-request-id": id, "cache-control": "no-store" };
    try {
      const c = await authenticateKey(req, scope);
      return NextResponse.json(await fn(req, c, await ctx.params), { status, headers });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: { code: CODES[e.status] ?? "error", message: e.message } }, { status: e.status, headers });
      if (e instanceof ZodError) return NextResponse.json({ error: { code: "invalid_request", message: e.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), issues: e.issues } }, { status: 400, headers });
      if (e instanceof SyntaxError) return NextResponse.json({ error: { code: "invalid_request", message: "Body must be valid JSON" } }, { status: 400, headers });
      console.error("[api/v1]", id, e);
      return NextResponse.json({ error: { code: "internal", message: `Internal error (request ${id})` } }, { status: 500, headers });
    }
  };
}

export const query = (req: Request) => Object.fromEntries(new URL(req.url).searchParams);
