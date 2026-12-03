"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { allowedEmails, isAllowedEmail, maskEmail } from "./allowlist";

export type SignInState = { error?: string; email?: string };

const credentials = z.object({
  email: z.email(),
  password: z.string().min(1),
});

/** Messages for the Supabase auth error codes a treasurer can actually hit. */
function messageFor(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "Email or password is incorrect.";
    case "email_not_confirmed":
      return "This email hasn't been confirmed yet. Confirm it in Supabase, then try again.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again.";
    default:
      return "Couldn't sign in right now. Check your connection and try again.";
  }
}

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  // Email addresses are case-insensitive; a phone keyboard may capitalise the first letter.
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const parsed = credentials.safeParse({ email, password: formData.get("password") });
  if (!parsed.success) return { error: "Enter your email address and password.", email };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: messageFor(error?.code), email };

  // A real Supabase account that isn't on the allow-list gets no session here.
  if (!isAllowedEmail(data.user.email)) {
    await supabase.auth.signOut();
    // For whoever reads the server logs (e.g. Vercel → Logs): why it was refused.
    const listed = allowedEmails().length;
    console.warn(
      `Sign-in refused for ${maskEmail(data.user.email ?? "")}: not in AUTH_ALLOWED_EMAILS ` +
        (listed ? `(${listed} address${listed === 1 ? "" : "es"} listed).` : "(the variable is empty or not set for this deployment)."),
    );
    return { error: "This account doesn't have access to Hazina.", email };
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
