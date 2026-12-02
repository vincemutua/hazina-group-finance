import { Suspense } from "react";
import { TopBar } from "@/components/dashboard/top-bar";
import { BottomTabBar } from "@/components/dashboard/bottom-tab-bar";
import { BellLink } from "@/components/dashboard/bell-link";
import { getUnsortedCount } from "@/lib/data/dashboard";

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        bell={
          <Suspense fallback={<BellLink count={null} />}>
            <UnsortedBell />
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
