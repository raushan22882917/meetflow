import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.fn(async (_m: unknown) => ({ messageId: "m1" }));
const createTransport = vi.fn(() => ({ sendMail }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

const env = process.env as Record<string, string | undefined>;
async function load() { vi.resetModules(); return import("@/lib/comms/email"); }

describe("email transport", () => {
  beforeEach(() => { for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_SECURE", "RESEND_API_KEY", "EMAIL_FROM"]) delete env[k]; sendMail.mockClear(); createTransport.mockClear(); });

  it("prefers SMTP over Resend, falls back to none", async () => {
    let m = await load(); expect(m.emailTransport()).toBeNull();
    env.RESEND_API_KEY = "r"; m = await load(); expect(m.emailTransport()).toBe("resend");
    env.SMTP_HOST = "smtp.example.com"; m = await load(); expect(m.emailTransport()).toBe("smtp");
  });

  it("sends through SMTP with STARTTLS on 587 and a plain-text alternative", async () => {
    Object.assign(env, { SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "587", SMTP_USER: "bot@acme.com", SMTP_PASS: "app-pass", EMAIL_FROM: "Notemaker <bot@acme.com>" });
    const m = await load();
    await m.sendEmail("you@x.com", "Hi", "<h2>Reset</h2><p>Click <a href='https://a.test/x'>here</a></p>");
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: "smtp.gmail.com", port: 587, secure: false, auth: { user: "bot@acme.com", pass: "app-pass" } }));
    const msg = sendMail.mock.calls[0][0] as any;
    expect(msg).toMatchObject({ from: "Notemaker <bot@acme.com>", to: "you@x.com", subject: "Hi" });
    expect(msg.text).toContain("Reset");
    expect(msg.text).not.toContain("<");
  });

  it("uses implicit TLS on port 465", async () => {
    Object.assign(env, { SMTP_HOST: "smtp.example.com", SMTP_PORT: "465", SMTP_USER: "u", SMTP_PASS: "p" });
    await (await load()).sendEmail("a@b.c", "s", "<p>x</p>");
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ secure: true, port: 465 }));
  });

  it("propagates SMTP failures so callers can show the real error", async () => {
    env.SMTP_HOST = "smtp.example.com";
    sendMail.mockRejectedValueOnce(new Error("535 Authentication failed"));
    await expect((await load()).sendEmail("a@b.c", "s", "<p>x</p>")).rejects.toThrow(/535/);
  });

  it("logs links (no network) when nothing is configured", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const r = await (await load()).sendEmail("a@b.c", "Reset", '<a href="https://app.test/reset?t=1">go</a>');
    expect(r).toEqual({ dev: true });
    expect(log).toHaveBeenCalledWith(expect.stringContaining("[email:dev]"), ["https://app.test/reset?t=1"]);
    log.mockRestore();
  });
});
