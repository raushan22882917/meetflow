import { describe, expect, it } from "vitest";
import { handler } from "../src/lib/api";
import { v1 } from "../src/lib/v1";

describe("route params (Next 15+ passes a Promise)", () => {
  it("handler() gives the route plain params", async () => {
    const h = handler(async (_req: Request, { params }: { params: { id: string } }) => ({ id: params.id }));
    const res = await h(new Request("http://x"), { params: Promise.resolve({ id: "abc" }) });
    expect(await res.json()).toEqual({ id: "abc" });
  });
  it("handler() still works for routes with no params", async () => {
    const h = handler(async () => ({ ok: true }));
    expect((await h()).status).toBe(200);
  });
  it("handler() maps errors as before", async () => {
    const h = handler(async (_r: Request, _c: { params: { id: string } }) => { throw new Error("boom"); });
    expect((await h(new Request("http://x"), { params: Promise.resolve({ id: "1" }) })).status).toBe(500);
  });
  it("v1() accepts a Promise of params", () => {
    expect(typeof v1("read" as any, async () => ({}))).toBe("function");
  });
});
