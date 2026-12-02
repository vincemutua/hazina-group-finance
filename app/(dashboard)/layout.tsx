import { TopBar } from "@/components/dashboard/top-bar";
import { BottomTabBar } from "@/components/dashboard/bottom-tab-bar";
import { toSortQueue } from "@/lib/sample-data";

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar unsortedCount={toSortQueue.length} />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-2 pb-28 md:px-6 lg:pb-12">
        {children}
      </main>
      <BottomTabBar />
    </div>
  );
}
