import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { initials } from "@/lib/format";

/** The treasurer's initial and a sign-out button. */
export function AccountMenu({ email }: { email: string }) {
  return (
    <form action={signOut} className="flex items-center gap-2">
      <span
        className="hidden size-10 place-items-center rounded-full bg-secondary text-sm font-semibold ring-1 ring-border sm:grid"
        title={email}
        aria-hidden
      >
        {initials(email.split("@")[0]!.replace(/[._-]+/g, " "))}
      </span>
      <button
        type="submit"
        className="grid size-10 place-items-center rounded-full bg-card ring-1 ring-border transition-colors hover:bg-accent"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="size-4.5" />
      </button>
    </form>
  );
}

export function AccountMenuSkeleton() {
  return <span className="size-10 animate-pulse rounded-full bg-secondary" aria-hidden />;
}
