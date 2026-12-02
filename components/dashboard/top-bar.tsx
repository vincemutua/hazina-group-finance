"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActive, navItems } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";

/** `bell` is a server-rendered slot (the unsorted count streams in from the database). */
export function TopBar({ bell }: { bell: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-360 items-center gap-4 px-(--space-page-x) md:h-20">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Hazina home">
          <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            H
          </span>
          <span className="text-lg font-semibold tracking-tight">Hazina</span>
        </Link>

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

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <ThemeToggle />
          {bell}
          <span
            className="grid size-10 place-items-center rounded-full bg-secondary text-sm font-semibold ring-1 ring-border"
            title="Treasurer"
          >
            TR
          </span>
        </div>
      </div>
    </header>
  );
}
