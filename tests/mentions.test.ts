import { describe, expect, it } from "vitest";
import { findMentions } from "../src/lib/notify-inbox";

const members = [
  { id: "u1", name: "Priya Sharma", email: "priya@acme.com" },
  { id: "u2", name: "Rahul Verma", email: "rahul.v@acme.com" },
  { id: "u3", name: "Priya Nair", email: "pnair@acme.com" },
];

describe("@mentions", () => {
  it("matches by unique first name, email prefix, or full email", () => {
    expect(findMentions("ping @rahul about docs", members)).toEqual(["u2"]);
    expect(findMentions("cc @pnair", members)).toEqual(["u3"]);
    expect(findMentions("cc @priya@acme.com", members)).toEqual(["u1"]);
  });
  it("ignores ambiguous or unknown names and de-duplicates", () => {
    expect(findMentions("@priya please look", members)).toEqual([]); // two Priyas: no guessing
    expect(findMentions("@nobody", members)).toEqual([]);
    expect(findMentions("@rahul and again @rahul", members)).toEqual(["u2"]);
  });
});
