import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Familjen_Grotesk, IBM_Plex_Mono } from "next/font/google";
import { cn } from "@/lib/utils";
import "./globals.css";

// Familjen Grotesk carries display and body both. A Swedish grotesque, which is
// not incidental for money being managed around a move to Stockholm.
const display = Familjen_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

// Every figure in the app is set in the mono, tabular, so amount columns align.
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Finance Tracker",
  description: "Track income, expenses, budgets, investments and savings goals.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the theme server-side so the `dark` class is present in the first HTML
  // byte — no flash of the wrong theme on load. Set by theme-toggle.tsx.
  const theme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";

  return (
    <html
      lang="en"
      className={cn(display.variable, mono.variable, theme === "dark" && "dark")}
    >
      <body className="font-display text-[15px] leading-[1.55] antialiased">
        {children}
      </body>
    </html>
  );
}
