import { describe, expect, it } from "vitest";
import { blocksSchema, escapeInline, blocksToMarkdown, filterSlash, inlineToHtml, markdownToBlocks, sectionsToBlocks, shortcut } from "../src/lib/blocks";

describe("block documents", () => {
  it("turns AI sections into headings, bullets and to-dos", () => {
    const b = sectionsToBlocks({ sections: [{ heading: "Pricing", points: ["Pro is 999", "GST extra"] }], next_steps: ["Send deck"] });
    expect(b.map((x) => x.type)).toEqual(["h2", "bullet", "bullet", "h2", "todo"]);
    expect(blocksToMarkdown(b)).toContain("- [ ] Send deck");
  });
  it("numbers lists and restarts after other blocks", () => {
    const md = blocksToMarkdown(markdownToBlocks("1. a\n2. b\ntext\n1. c"));
    expect(md).toContain("1. a\n2. b");
    expect(md).toMatch(/text\n\n1\. c/);
  });
  it("round-trips markdown pastes", () => {
    const md = "# Title\n\n- one\n  - nested\n- [x] done\n\n> quote\n\n> 💡 tip\n\n```\ncode here\n```\n\n---\n";
    const blocks = markdownToBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual(["h1", "bullet", "bullet", "todo", "quote", "callout", "code", "divider"]);
    expect(blocks[2].indent).toBe(1);
    expect(blocks[3].checked).toBe(true);
    expect(blocksToMarkdown(blocks).trim()).toBe(md.trim());
  });
  it("detects typing shortcuts", () => {
    expect(shortcut("## Plan")).toEqual({ type: "h2", rest: "Plan" });
    expect(shortcut("[] call Priya")).toMatchObject({ type: "todo", rest: "call Priya", checked: false });
    expect(shortcut("- item")).toMatchObject({ type: "bullet" });
    expect(shortcut("1. first")).toMatchObject({ type: "number" });
    expect(shortcut("---")).toMatchObject({ type: "divider" });
    expect(shortcut("plain")).toBeNull();
  });
  it("renders inline formatting safely", () => {
    expect(inlineToHtml("**b** and *i* and `c<d>` and ~~s~~")).toBe("<b>b</b> and <i>i</i> and <code>c&lt;d&gt;</code> and <s>s</s>");
    expect(inlineToHtml("<script>alert(1)</script>")).not.toContain("<script>");
    expect(inlineToHtml("[x](javascript:alert(1))")).toContain('href="#"');
    expect(inlineToHtml("[ok](https://a.com/?q=1&r=2)")).toContain('href="https://a.com/?q=1&amp;r=2"');
  });
  it("keeps escaped markdown characters literal", () => {
    expect(inlineToHtml(escapeInline("2*3*4 and `x` [a](b)"))).toBe("2*3*4 and `x` [a](b)");
  });
  it("filters the slash menu and validates saved blocks", () => {
    expect(filterSlash("todo")[0].type).toBe("todo");
    expect(filterSlash("zzzz")).toHaveLength(0);
    expect(blocksSchema.safeParse([{ id: "a", type: "p", text: "x" }]).success).toBe(true);
    expect(blocksSchema.safeParse([{ id: "a", type: "evil", text: "x" }]).success).toBe(false);
  });
});
