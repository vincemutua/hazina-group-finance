// Runs before every page request (see `config.matcher`). Two jobs:
//  1. Refresh the Supabase session cookie when its access token is about to expire.
//  2. Optimistic redirect: signed out -> /login, signed in on /login -> dashboard.
// This is a convenience, not the security boundary: lib/auth/session.ts re-checks the
// session next to every data read and in every server action.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authDisabled, isAllowedEmail } from "@/lib/auth/allowlist";

const PUBLIC_PATHS = ["/login"];

export async function proxy(request: NextRequest) {
  // The monthly report job (Vercel Cron) has no session: the route checks CRON_SECRET itself.
  if (request.nextUrl.pathname.startsWith("/api/cron/")) return NextResponse.next();

  // Sign-in switched off (AUTH_DISABLED=true): let every page through, skip /login.
  if (authDisabled()) {
    return request.nextUrl.pathname === "/login" ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // Make refreshed cookies visible to this request's render and send them to the browser.
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          // No CDN may cache a response that carries someone's session cookie.
          Object.assign(cacheHeaders, headers);
          Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims: it can cause random sign-outs.
  const { data } = await supabase.auth.getClaims();
  const signedIn = isAllowedEmail(data?.claims?.email);

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!signedIn && !isPublic) return redirectTo("/login", request, response, cacheHeaders);
  if (signedIn && isPublic) return redirectTo("/", request, response, cacheHeaders);
  return response;
}

/** Redirect while keeping any refreshed session cookies and their no-cache headers. */
function redirectTo(path: string, request: NextRequest, from: NextResponse, headers: Record<string, string>) {
  const to = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((c) => to.cookies.set(c));
  Object.entries(headers).forEach(([k, v]) => to.headers.set(k, v));
  return to;
}

export const config = {
  matcher: [
    // Everything except Next.js internals and static files.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
