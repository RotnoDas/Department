import { NextResponse } from "next/server";

/**
 * Edge route guard for Next.js 16: prevents unauthenticated access to /dashboard/* routes
 * before client JavaScript loads, while letting role-specific layouts enforce fine-grained checks.
 */
export function proxy(request) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/dashboard")) {
    const hasSessionCookie = request.cookies
      .getAll()
      .some((cookie) => cookie.name.includes("better-auth.session_token") && Boolean(cookie.value));

    if (!hasSessionCookie) {
      const loginUrl = new URL("/login-required", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
