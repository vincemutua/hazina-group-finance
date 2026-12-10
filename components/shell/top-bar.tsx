"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActive, RECORD, TOP_NAV } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Hazina, home">
      <span className="grid size-9 place-items-center rounded-xl bg-hero text-sm font-bold text-hero-accent ring-1 ring-hero-border">H</span>
      <span className="text-lg font-bold tracking-tight">Hazina</span>
    </Link>
  );
}

/** Laptop: brand, pill navigation, + Record; phone: brand and the account controls only. */
export function TopBar({ account }: { account: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-360 items-center gap-4 px-(--space-page-x) lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <Brand />
        <Suspense fallback={<PillNav pathname={null} />}>
          <PillNavLive />
        </Suspense>
        <div className="ml-auto flex items-center gap-2 lg:ml-0 lg:justify-self-end">
          <Link
            href={RECORD.href}
            className="hidden h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 lg:flex"
          >
            <Plus className="size-4" /> Record
          </Link>
          <ThemeToggle />
          {account}
        </div>
      </div>
    </header>
  );
}

function PillNavLive() {
  return <PillNav pathname={usePathname()} />;
}

function PillNav({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 rounded-full bg-card p-1.5 ring-1 ring-border lg:flex">
      {TOP_NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium transition-colors",
              active ? "bg-hero text-hero-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
