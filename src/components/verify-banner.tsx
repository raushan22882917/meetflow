"use client";
import { useState } from "react";

export function VerifyBanner({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sent" | "err">("idle");
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300 dark:text-amber-200">
      <span>Please verify <b>{email}</b> to accept workspace invites and receive reminders.</span>
      <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60" disabled={state === "sent"}
        onClick={async () => { const r = await fetch("/api/account/resend", { method: "POST" }); setState(r.ok ? "sent" : "err"); }}>
        {state === "sent" ? "Email sent ✓" : state === "err" ? "Try again later" : "Resend email"}
      </button>
    </div>
  );
}
