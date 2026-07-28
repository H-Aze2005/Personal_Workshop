"use client";

import { useEffect } from "react";
import { Logo } from "@/components/brand/logo";
import "./globals.css";

// Last-resort boundary: catches failures in the root layout itself, where
// app/error.tsx cannot help. It replaces the root layout, so it must render its
// own <html> and <body>.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    // Replaces the root layout, so the font variables it declares aren't in scope
    // here — this screen falls back to the system sans by design.
    <html lang="en">
      <body className="bg-background text-foreground antialiased">
        <main className="flex min-h-screen items-center justify-center p-4">
          <div className="w-full max-w-md rounded-panel border border-border bg-card p-6 text-card-foreground">
            <Logo size={36} />
            <h1 className="mt-3 text-xl font-semibold">The app failed to start</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Your data is safe. This is usually the database being unreachable.
            </p>
            {error.digest && (
              <p className="mt-2 font-mono text-xs text-muted-foreground">
                Reference: {error.digest}
              </p>
            )}
            <button
              onClick={reset}
              className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
