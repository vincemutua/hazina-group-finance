import { Suspense } from "react";
import { TopBar } from "@/components/shell/top-bar";
import { BottomTabBar } from "@/components/shell/bottom-tab-bar";
import { AccountMenu, AccountMenuSkeleton } from "@/components/shell/account-menu";
import { authDisabled } from "@/lib/auth/allowlist";
import { requireUser } from "@/lib/auth/session";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        account={
          <Suspense fallback={<AccountMenuSkeleton />}>
            <Account />
          </Suspense>
        }
      />
      <main className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-(--space-grid) px-(--space-page-x) pt-2 pb-32 lg:pb-12">{children}</main>
      <BottomTabBar />
    </div>
  );
}

async function Account() {
  const user = await requireUser();
  if (authDisabled())
    return <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground ring-1 ring-border">Sign-in off</span>;
  return <AccountMenu email={user.email} />;
}
