import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// NOTE: This is an OPTIMISTIC check only — it confirms a session cookie exists
// so we can redirect logged-out users for a good UX. It is NOT the real
// authorization layer. Every protected page and Server Action independently
// verifies the session via auth.api.getSession (see app/actions/transactions.ts).
export async function middleware(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
