import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // Familjen Grotesk carries display AND body — a Swedish grotesque, which
        // is not incidental for money being managed around a move to Stockholm.
        sans: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        warn: "hsl(var(--warn))",
        // The value axis. Replaces the text-green-600 / text-red-600 literals
        // that were repeated across six files with no dark-mode variant.
        flow: {
          in: "hsl(var(--flow-in))",
          out: "hsl(var(--flow-out))",
          mid: "hsl(var(--flow-mid))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
      },
      borderRadius: {
        panel: "var(--radius-panel)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "var(--radius-chip)",
      },
      letterSpacing: {
        tightest: "-0.03em",
      },
      boxShadow: {
        // Light mode has no drop shadows at all — the hairline border and the
        // tinted ground do the separating. This is reserved for true overlays.
        overlay:
          "0 16px 48px -12px hsl(265 60% 12% / 0.28), 0 0 0 1px hsl(var(--border))",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "translate(-50%, -50%) scale(0.97)" },
          to: { opacity: "1", transform: "translate(-50%, -50%) scale(1)" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
        "scale-in": "scale-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1)",
      },
    },
  },
  // Imported rather than require()d: Node 20+ loads this .ts config as ESM, where
  // `require` is undefined and the dev server crashes on first CSS compile.
  plugins: [tailwindcssAnimate],
};

export default config;
