import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        border: "hsl(var(--border))", background: "hsl(var(--background))", foreground: "hsl(var(--foreground))",
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--foreground))" },
        accent: "hsl(var(--accent))",
        card: "hsl(var(--card))",
        sidebar: { DEFAULT: "hsl(var(--sidebar))", border: "hsl(var(--sidebar-border))" },
        brand: { DEFAULT: "hsl(var(--brand))", 2: "hsl(var(--brand-2))", foreground: "hsl(var(--brand-foreground))" },
      },
      borderRadius: { lg: "0.5rem", md: "0.375rem", sm: "0.25rem", xl: "0.75rem", "2xl": "1rem" },
      letterSpacing: { eyebrow: "0.2em" },
    },
  },
  plugins: [],
};
export default config;
