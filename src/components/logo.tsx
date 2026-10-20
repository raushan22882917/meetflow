import { cn } from "@/lib/utils";

/** Mark: a speech bubble (the meeting) holding a check (the action). Monochrome to sit on the dark canvas. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={cn("shrink-0", className)} aria-hidden>
      <path d="M15 8h34a9 9 0 0 1 9 9v21a9 9 0 0 1-9 9H33.5l-12 10.6c-1.1 1-2.9.2-2.9-1.3V47H15a9 9 0 0 1-9-9V17a9 9 0 0 1 9-9z" fill="currentColor" />
      <path d="M21 28.2l8 8L44 21" fill="none" stroke="hsl(var(--background))" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 28, className, text = true }: { size?: number; className?: string; text?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight text-foreground", className)}>
      <LogoMark size={size} />
      {text && <span style={{ fontSize: size * 0.62 }}>Notemaker</span>}
    </span>
  );
}

/** App-shell variant: mark sits in a brand-gradient tile for a product-icon feel in the sidebar. */
export function AppLogo({ size = 26, className, text = true }: { size?: number; className?: string; text?: boolean }) {
  const box = Math.round(size * 1.5);
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight text-foreground", className)}>
      <span className="brand-gradient grid shrink-0 place-items-center rounded-xl text-white shadow-soft" style={{ width: box, height: box }}>
        <LogoMark size={size * 0.72} />
      </span>
      {text && <span style={{ fontSize: size * 0.62 }}>Notemaker</span>}
    </span>
  );
}
