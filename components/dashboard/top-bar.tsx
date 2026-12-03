"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActive, navItems } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";

/**
 * `bell` and `account` are server-rendered slots: the unsorted count and the signed-in
 * user stream in from the server behind their own Suspense boundaries.
 */
export function TopBar({
  bell,
  account,
}: {
  bell: React.ReactNode;
  account: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-360 items-center gap-4 px-(--space-page-x) md:h-20">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          aria-label="Hazina home"
        >
          <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            H
          </span>
          <span className="text-lg font-semibold tracking-tight">Hazina</span>
        </Link>

        <Suspense fallback={<MainNav pathname={null} />}>
          <LiveMainNav />
        </Suspense>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <ThemeToggle />
          {bell}
          {account}
        </div>
      </div>
    </header>
  );
}

/**
 * usePathname() on a dynamic route ([id]) needs request data, so it sits in its own
 * Suspense boundary; the fallback renders the same links with nothing highlighted.
 */
function LiveMainNav() {
  return <MainNav pathname={usePathname()} />;
}

function MainNav({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="mx-auto hidden items-center gap-1 rounded-full bg-card p-1.5 ring-1 ring-border lg:flex"
    >
      {navItems.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
