"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/brand/logo";

// Catches anything thrown while rendering a route or awaiting its data — most
// realistically a database or upstream-API failure. Without this the user gets an
// unstyled Next.js crash screen with no way back.
export default function Error({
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
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="p-6 pb-0">
          <Logo size={36} className="mb-2" />
          <CardTitle className="text-xl">This page failed to load</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-6">
          <p className="text-sm text-muted-foreground">
            Your data is safe. Try again, and if it keeps happening check that the
            database is running.
          </p>
          {error.digest && (
            <p className="num text-xs text-muted-foreground">
              Reference: {error.digest}
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={reset}>Try again</Button>
            <Button variant="outline" onClick={() => (window.location.href = "/dashboard")}>
              Back to dashboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
