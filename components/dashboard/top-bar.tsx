"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActive, navItems } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";

export function TopBar({ unsortedCount }: { unsortedCount: number }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-4 md:h-20 md:px-6">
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
          <Link
            href="/collections"
            className="relative grid size-10 place-items-center rounded-full bg-card ring-1 ring-border transition-colors hover:bg-accent"
            aria-label={`${unsortedCount} payments to sort`}
          >
            <Bell className="size-[18px]" />
            {unsortedCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular">
                {unsortedCount}
              </span>
            )}
          </Link>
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
