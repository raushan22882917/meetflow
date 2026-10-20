import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-md hover:bg-primary/90",
        brand: "brand-gradient text-brand-foreground shadow-md hover:shadow-lg hover:brightness-110",
        outline: "border border-border bg-muted/30 text-foreground hover:bg-muted/70",
        ghost: "text-foreground hover:bg-muted/60",
        destructive: "border border-red-500/30 bg-red-500/15 text-red-300 hover:bg-red-500/25",
        success: "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25",
      },
      size: { default: "h-9 px-4", sm: "h-8 px-3 text-xs", lg: "h-11 px-6 text-base", icon: "h-8 w-8" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...p }, ref) => {
  const C = asChild ? Slot : "button";
  return <C ref={ref} className={cn(variants({ variant, size }), className)} {...p} />;
});
Button.displayName = "Button";

/** Same look for plain <a>/<Link> call-to-actions on marketing pages. */
export const ctaClass = (variant: "primary" | "outline" = "primary", size: "md" | "lg" = "md") =>
  cn("inline-flex items-center justify-center rounded-md font-medium transition-colors", size === "lg" ? "px-6 py-3 text-[15px]" : "px-4 py-2 text-sm",
    variant === "primary" ? "bg-primary text-primary-foreground shadow-md hover:bg-primary/90" : "border border-border bg-muted/30 text-foreground hover:bg-muted/70");
