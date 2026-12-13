import { describe, expect, it } from "vitest";
import { fixNames } from "../worker/src/name";

describe("fixNames", () => {
  const v = ["Raushan Kumar", "Autobot360", "Priyanka"];
  it("puts back a name that is one letter off", () => {
    expect(fixNames("Roushan will send the report", v)).toBe("Raushan will send the report");
    expect(fixNames("ask Priyanka about it", v)).toBe("ask Priyanka about it");
    expect(fixNames("Priyank said yes", v)).toBe("Priyanka said yes");
  });
  it("leaves ordinary words and short words alone", () => {
    expect(fixNames("the deadline is Friday", v)).toBe("the deadline is Friday");
    expect(fixNames("Kumar and Ravi", v)).toBe("Kumar and Ravi");
  });
  it("does nothing without a vocabulary", () => { expect(fixNames("hello Roushan", [])).toBe("hello Roushan"); });
});
