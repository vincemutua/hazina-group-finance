// Who may use the app. Supabase sign-ups should be switched off, but the publishable key is
// public, so this list is the real gate: a valid Supabase session whose email is not listed
// here is treated as signed out everywhere (proxy, data reads, server actions).
//
// AUTH_ALLOWED_EMAILS: one or more emails, case-insensitive, separated by commas, semicolons
// or spaces. Quotes pasted around the value (common in hosting dashboards) are ignored.
// Unset means nobody can sign in.
// Plain module (no "server-only") because proxy.ts imports it too.

/**
 * Switch: AUTH_DISABLED=true turns sign-in off everywhere (proxy, data reads, server actions).
 * Anyone with the link can then see and change the data, so use it only while the database
 * holds demo data. Remove the variable to turn sign-in back on.
 */
export function authDisabled(): boolean {
  return process.env.AUTH_DISABLED === "true";
}

export function allowedEmails(): string[] {
  return (process.env.AUTH_ALLOWED_EMAILS ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.replace(/^["']+|["']+$/g, "").trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedEmail(email: unknown): email is string {
  return typeof email === "string" && allowedEmails().includes(email.trim().toLowerCase());
}

/** "tre…@example.com" (from treasurer@example.com): enough to recognise an address in the logs without writing it out. */
export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 3)}…@${domain}`;
}
