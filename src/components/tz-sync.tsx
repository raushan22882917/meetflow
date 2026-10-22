"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Detects the browser's time zone once, remembers it in a cookie, and saves it on the profile so reminders and the bot schedule use it too. */
export function TzSync({ saved }: { saved: string }) {
  const router = useRouter();
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz) return;
      const had = document.cookie.split("; ").find((c) => c.startsWith("tz="))?.slice(3);
      if (had !== encodeURIComponent(tz)) {
        document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }
      if (tz !== saved && !sessionStorage.getItem("tz-saved")) {
        sessionStorage.setItem("tz-saved", "1");
        fetch("/api/me/timezone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ timezone: tz }) }).catch(() => {});
      }
    } catch { /* no Intl or storage: stay on the server default */ }
  }, [saved, router]);
  return null;
}
