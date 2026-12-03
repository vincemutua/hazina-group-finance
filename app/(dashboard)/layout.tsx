import { Suspense } from "react";
import { TopBar } from "@/components/dashboard/top-bar";
import { BottomTabBar } from "@/components/dashboard/bottom-tab-bar";
import { BellLink } from "@/components/dashboard/bell-link";
import { AccountMenu, AccountMenuSkeleton } from "@/components/dashboard/account-menu";
import { getUnsortedCount } from "@/lib/data/dashboard";
import { requireUser } from "@/lib/auth/session";
import { authDisabled } from "@/lib/auth/allowlist";

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        bell={
          <Suspense fallback={<BellLink count={null} />}>
            <UnsortedBell />
          </Suspense>
        }
        account={
          <Suspense fallback={<AccountMenuSkeleton />}>
            <Account />
          </Suspense>
        }
      />
      <main className="mx-auto w-full max-w-360 flex-1 px-(--space-page-x) pt-2 pb-28 lg:pb-12">
        {children}
      </main>
      <BottomTabBar />
    </div>
  );
}

async function UnsortedBell() {
  return <BellLink count={await getUnsortedCount()} />;
}

async function Account() {
  const user = await requireUser();
  if (authDisabled()) {
    return (
      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground ring-1 ring-border">
        Sign-in off
      </span>
    );
  }
  return <AccountMenu email={user.email} />;
}
