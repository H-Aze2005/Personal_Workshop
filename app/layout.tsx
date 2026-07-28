import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Finance Tracker",
  description: "Track income, expenses, and budget.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the theme server-side so the `dark` class is present in the first HTML
  // byte — no flash of the wrong theme on load. Set by theme-toggle.tsx.
  const theme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";

  return (
    <html lang="en" className={theme === "dark" ? "dark" : undefined}>
      <body>{children}</body>
    </html>
  );
}
