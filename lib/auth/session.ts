import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { authDisabled, isAllowedEmail } from "./allowlist";

export type SessionUser = { id: string; email: string };

/** Stands in for the treasurer while sign-in is switched off (AUTH_DISABLED=true). */
const NO_SIGN_IN: SessionUser = { id: "auth-disabled", email: "Sign-in is off" };

/**
 * The signed-in treasurer for this request, or null.
 *
 * getClaims() verifies the session JWT's signature (locally, against the project's
 * published keys) instead of trusting the cookie. React's cache() runs it once per
 * request however many data reads ask for it.
 *
 * io() first: getClaims() compares the token's expiry with Date.now(). Prefetch prerenders
 * can read cookies, so without this the clock read would happen during a prerender.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (authDisabled()) return NO_SIGN_IN;
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || !isAllowedEmail(claims.email)) return null;
  return { id: claims.sub, email: claims.email };
});

/**
 * Data Access Layer gate. Every database read (lib/data/sql.ts) and every server action
 * calls this, so data is protected even if the proxy is bypassed or misconfigured.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
