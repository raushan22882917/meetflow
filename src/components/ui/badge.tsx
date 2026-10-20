import { cn } from "@/lib/utils";

/** Tinted pills: translucent fill + 20% border + light text, 8px radius, 11px type. */
const tones = {
  gray: "border-white/10 bg-white/5 text-muted-foreground",
  green: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
  red: "border-red-400/20 bg-red-400/10 text-red-300",
  amber: "border-amber-400/20 bg-amber-400/10 text-amber-300",
  blue: "border-sky-400/20 bg-sky-400/10 text-sky-300",
  violet: "border-purple-400/20 bg-purple-400/10 text-purple-300",
  brand: "border-brand/25 bg-brand/10 text-brand",
};

export function Badge({ tone = "gray", className, ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return <span className={cn("inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-medium leading-none", tones[tone], className)} {...p} />;
}

export const priorityTone = { LOW: "gray", MEDIUM: "blue", HIGH: "red" } as const;
export const statusTone = { PENDING_REVIEW: "amber", TODO: "gray", IN_PROGRESS: "blue", DONE: "green", REJECTED: "red" } as const;
