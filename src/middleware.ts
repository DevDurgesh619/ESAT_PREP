// Edge-runtime middleware. Light-touch by design: it only checks for the
// presence of the Auth.js session cookie. Status and onboarding-state checks
// (which require DB access) are done in server components / layouts via
// lib/session.ts — the middleware just blocks anonymous traffic earlier so
// pages don't render before redirecting.
import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAMES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
];

const PROTECTED_PREFIXES = ["/onboarding", "/dashboard", "/admin", "/practice", "/mock"];
const REDIRECT_IF_AUTHED = ["/signin", "/signup"];

function hasSessionCookie(req: NextRequest): boolean {
  return SESSION_COOKIE_NAMES.some((name) => req.cookies.get(name));
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const authed = hasSessionCookie(req);

  if (!authed && PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) {
    const url = req.nextUrl.clone();
    url.pathname = "/signin";
    return NextResponse.redirect(url);
  }

  if (authed && REDIRECT_IF_AUTHED.includes(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard"; // dashboard page does the finer-grained routing
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/onboarding/:path*",
    "/dashboard/:path*",
    "/admin/:path*",
    "/practice/:path*",
    "/mock/:path*",
    "/signin",
    "/signup",
  ],
};
