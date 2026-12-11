import { beforeEach, describe, expect, it, vi } from "vitest";

const row = vi.hoisted(() => ({ value: null as null | { provider: string } }));
vi.mock("../src/lib/db", () => ({
  db: { integration: { findUnique: vi.fn(async (a: any) => (row.value && a.where.workspaceId_provider.provider === row.value.provider ? row.value : null)) } },
}));
vi.mock("../src/lib/integrations/store", () => ({ adapterCtx: vi.fn(async () => ({ fetch, tokens: { accessToken: "drive-only-token" } })) }));
vi.mock("../src/lib/knowledge", () => ({ addDoc: vi.fn() }));

import { getDrivePickerConfig } from "../src/lib/google-workspace";
import { commsOAuth } from "../src/lib/comms/oauth";

describe("Drive file picker", () => {
  beforeEach(() => { row.value = null; process.env.GOOGLE_PICKER_API_KEY = "key"; process.env.GOOGLE_PICKER_APP_ID = "123"; process.env.GOOGLE_CLIENT_ID = "cid"; });

  it("asks only for drive.file when connecting Drive", () => {
    const url = commsOAuth["google-drive"].authUrl("s", "https://x/cb");
    const scope = new URL(url).searchParams.get("scope");
    expect(scope).toBe("https://www.googleapis.com/auth/drive.file");
  });
  it("keeps Gmail send-only and out of the Drive connection", () => {
    const scope = new URL(commsOAuth["google-workspace"].authUrl("s", "https://x/cb")).searchParams.get("scope");
    expect(scope).toBe("https://www.googleapis.com/auth/gmail.send");
    expect(scope).not.toMatch(/drive/);
  });
  it("refuses to hand out a picker token when Drive is not connected", async () => {
    await expect(getDrivePickerConfig("ws1")).rejects.toThrow(/not connected/i);
  });
  it("returns the Drive token and picker settings when connected", async () => {
    row.value = { provider: "google-drive" };
    expect(await getDrivePickerConfig("ws1")).toEqual({ accessToken: "drive-only-token", apiKey: "key", appId: "123" });
  });
  it("reports a clear error when the picker key is not configured", async () => {
    delete process.env.GOOGLE_PICKER_API_KEY;
    row.value = { provider: "google-drive" };
    await expect(getDrivePickerConfig("ws1")).rejects.toThrow(/not configured/i);
  });
});
