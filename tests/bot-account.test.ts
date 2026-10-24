import { describe, expect, it } from "vitest";
import { parseState } from "../src/lib/bot-account";

const state = { cookies: [{ name: "SID", domain: ".google.com", value: "x" }], origins: [] };
describe("bot account file", () => {
  it("accepts base64 and raw json from the sign-in script", () => {
    expect(parseState(Buffer.from(JSON.stringify(state)).toString("base64")).cookies).toHaveLength(1);
    expect(parseState(JSON.stringify(state)).cookies).toHaveLength(1);
  });
  it("rejects files that are not a Google login", () => {
    expect(() => parseState("hello")).toThrow();
    expect(() => parseState(JSON.stringify({ cookies: [{ name: "foo", domain: ".example.com" }] }))).toThrow(/signed in/);
  });
});
