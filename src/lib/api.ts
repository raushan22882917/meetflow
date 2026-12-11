import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./rbac";

// Next 15+ passes route params as a Promise. Handlers keep receiving plain params; the wrapper
// awaits them, and the exported function's type says "Promise" so Next's route validator is satisfied.
type Wrapped<T> = T extends { params: infer P } ? Omit<T, "params"> & { params: Promise<P> } : T;
type WrappedArgs<A extends unknown[]> = { [K in keyof A]: Wrapped<A[K]> };

async function resolveParams(a: unknown): Promise<unknown> {
  if (a && typeof a === "object" && "params" in a && (a as any).params && typeof (a as any).params.then === "function") {
    return { ...(a as object), params: await (a as any).params };
  }
  return a;
}

/** Wrap an API handler: maps HttpError/ZodError to JSON responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response | object>) {
  return async (...args: WrappedArgs<A>) => {
    try {
      const resolved = (await Promise.all(args.map(resolveParams))) as A;
      const r = await fn(...resolved);
      return r instanceof Response ? r : NextResponse.json(r);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", issues: e.issues }, { status: 400 });
      console.error(e);
      return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
  };
}
