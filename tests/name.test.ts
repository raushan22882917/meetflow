import { describe, expect, it } from "vitest";
import { lev, looksLikeQuestion, nameLike, translit } from "../worker/src/name";

describe("fuzzy name matching", () => {
  it("transliterates Devanagari roughly", () => { expect(translit("मिसका")).toBe("miska"); expect(translit("इसका")).toBe("iska"); });
  it("computes edit distance", () => { expect(lev("mishka", "miska")).toBe(1); expect(lev("abc", "abc")).toBe(0); });
  it.each(["Miska what is the code", "mishka, bot ka naam kya hai", "मिसका लॉन्च टेस्ट", "Meeska bolo"])("hears the name in %s", (t) => expect(nameLike(t)).toBe(true));
  it.each(["let us plan the demo", "send the slides to everyone", "kal demo ke liye slides bhej dena", "the mission is clear", "यह मैच अच्छा था"])("ignores %s", (t) => expect(nameLike(t)).toBe(false));
  it("spots questions in English, Hinglish and Hindi", () => {
    expect(looksLikeQuestion("bot ka naam kya hai")).toBe(true);
    expect(looksLikeQuestion("free launch period कब खत्म होता है")).toBe(true);
    expect(looksLikeQuestion("send the slides")).toBe(false);
  });
});

describe("split names", () => {
  it.each(["Ms K bhoot, kahan naam kahan hai?", "miss ka bot ka naam kya hai"])("joins %s", (t) => expect(nameLike(t)).toBe(true));
  it("does not fire on ordinary words", () => { expect(nameLike("it is a mess to ask")).toBe(false); expect(nameLike("my sister ka phone")).toBe(false); });
});

describe("precision: common Hindi words are not the bot's name", () => {
  it.each(["uska board ka naam kya hai", "iska matlab kya hai", "kiska phone hai", "उसका नाम क्या है"])("ignores %s", (t) => expect(nameLike(t)).toBe(false));
});

import { nameLikeLoose } from "../worker/src/name";
describe("nameLikeLoose (short real-voice calls)", () => {
  it("accepts how real voices garble the name", () => {
    for (const t of ["HMiska", "Kiska?", "hey miska", "Miska, what is the price?"]) expect(nameLikeLoose(t)).toBe(true);
  });
  it("does not treat everyday sentences as a call", () => {
    for (const t of ["kiska board hai yaar", "uska board ka naam kya hai", "what is the price of the plan today", "must we do this now please"]) expect(nameLikeLoose(t)).toBe(false);
  });
});

import { echoOf } from "../worker/src/name";
describe("echoOf", () => {
  it("recognises the bot's own words coming back", () => {
    expect(echoOf("the pro plan costs 999 rupees", "The Pro plan costs 999 rupees per month.")).toBe(true);
    expect(echoOf("Mishka how much is the team plan", "The Pro plan costs 999 rupees per month.")).toBe(false);
    expect(echoOf("yes", "yes it is")).toBe(false);
  });
});
