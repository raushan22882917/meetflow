import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./rbac";

/** Wrap an API handler: maps HttpError/ZodError to JSON responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response | object>) {
  return async (...args: A) => {
    try {
      const r = await fn(...args);
      return r instanceof Response ? r : NextResponse.json(r);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", issues: e.issues }, { status: 400 });
      console.error(e);
      return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
  };
}
