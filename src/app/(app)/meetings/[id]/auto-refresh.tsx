"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function AutoRefresh() {
  const r = useRouter();
  useEffect(() => { const t = setInterval(() => r.refresh(), 2500); return () => clearInterval(t); }, [r]);
  return null;
}
