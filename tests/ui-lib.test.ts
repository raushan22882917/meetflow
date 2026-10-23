import { describe, expect, it, vi } from "vitest";
import { toast } from "../src/lib/toast";

describe("toast helper", () => {
  it("raises a window event with the message and kind, and is a no-op without a window", () => {
    expect(() => toast("hi")).not.toThrow(); // node: no window
    const seen: unknown[] = [];
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    vi.stubGlobal("CustomEvent", class extends Event { detail: unknown; constructor(t: string, i: { detail: unknown }) { super(t); this.detail = i.detail; } });
    target.addEventListener("app:toast", (e) => seen.push((e as CustomEvent).detail));
    toast("Saved");
    toast("Nope", "error");
    expect(seen).toEqual([{ message: "Saved", kind: "success" }, { message: "Nope", kind: "error" }]);
    vi.unstubAllGlobals();
  });
});
