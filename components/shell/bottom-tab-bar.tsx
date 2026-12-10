"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { isActive, RECORD, TAB_NAV } from "./nav";

/** Phone: Home · Kitty · (+ Record) · Events · Members. + Record is the raised button in the middle. */
export function BottomTabBar() {
  return (
    <Suspense fallback={<Tabs pathname={null} />}>
      <TabsLive />
    </Suspense>
  );
}

function TabsLive() {
  return <Tabs pathname={usePathname()} />;
}

function Tabs({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TAB_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          if (item.href === RECORD.href)
            return (
              <li key={item.href} className="grid place-items-center">
                <Link
                  href={item.href}
                  aria-label="Record money in or out"
                  aria-current={active ? "page" : undefined}
                  className="-mt-6 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95"
                >
                  <Icon className="size-6" strokeWidth={2.5} />
                </Link>
              </li>
            );
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className={cn("grid h-7 w-11 place-items-center rounded-full transition-colors", active && "bg-primary/12")}>
                  <Icon className="size-5" />
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
