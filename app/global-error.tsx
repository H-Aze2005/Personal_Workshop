"use client";

import { useEffect } from "react";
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
    <html lang="en">
      <body>
        <main className="flex min-h-screen items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg border bg-card p-6 text-card-foreground shadow-sm">
            <h1 className="text-xl font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              The app failed to start. Your data is safe.
            </p>
            {error.digest && (
              <p className="mt-2 text-xs text-muted-foreground">Reference: {error.digest}</p>
            )}
            <button
              onClick={reset}
              className="mt-4 inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
