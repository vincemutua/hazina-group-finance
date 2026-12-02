"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const avatarClass =
  "grid size-10 place-items-center rounded-full bg-secondary text-sm font-semibold uppercase ring-1 ring-border";

/** Initials avatar that opens a menu with the signed-in email and Sign out. */
export function AccountMenu({ email }: { email: string }) {
  const [pending, startTransition] = useTransition();
  const initials = email.slice(0, 2);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={`${avatarClass} transition-colors hover:bg-accent`}
        aria-label={`Account: ${email}`}
      >
        {initials}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block text-xs text-muted-foreground">Signed in as</span>
            <span className="block truncate text-sm font-medium text-foreground">{email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={pending} onClick={() => startTransition(() => signOut())}>
          <LogOut />
          {pending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Placeholder while the session streams in. */
export function AccountMenuSkeleton() {
  return <span className={`${avatarClass} animate-pulse text-transparent`} aria-hidden />;
}
