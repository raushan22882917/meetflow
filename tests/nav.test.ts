import { describe, expect, it } from "vitest";
import { NAV, activeGroup, activeHref, isGroup } from "../src/components/nav-config";

describe("sidebar menu", () => {
  const hrefs = NAV.flatMap((i) => (isGroup(i) ? i.children.map((c) => c.href) : [i.href]));
  it("lists every page once", () => {
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const h of ["/dashboard", "/meetings", "/calendar", "/tasks", "/review", "/projects", "/ask", "/search", "/digest", "/inbox", "/integrations", "/automations", "/team", "/billing", "/settings"]) expect(hrefs).toContain(h);
  });
  it("highlights the most specific link and opens its group", () => {
    expect(activeHref("/meetings/abc123")).toBe("/meetings");
    expect(activeHref("/meetings/new")).toBe("/meetings/new");
    expect(activeGroup("/meetings/new")).toBe("meetings");
    expect(activeGroup("/review")).toBe("tasks");
    expect(activeGroup("/dashboard")).toBeNull();
    expect(activeGroup("/inbox")).toBeNull();
    expect(activeHref("/settings/account")).toBe("/settings");
    expect(activeHref("/nowhere")).toBeNull();
  });
});
