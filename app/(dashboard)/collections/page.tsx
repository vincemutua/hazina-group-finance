import type { Metadata } from "next";
import { Suspense } from "react";
import { getInbox } from "@/lib/data/inbox";
import { eatDate } from "@/lib/data/time";
import { formatWhenEAT } from "@/lib/format";
import { Inbox } from "@/components/inbox/inbox";

export const metadata: Metadata = { title: "To sort" };

export default function CollectionsPage() {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">To sort</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Who sent it, which members it&apos;s for, and what for. Hazina suggests; you confirm.
        </p>
      </div>
      <Suspense fallback={<InboxSkeleton />}>
        <InboxLoader />
      </Suspense>
    </div>
  );
}

async function InboxLoader() {
  const data = await getInbox(); // request-time (connection() + signed-in check inside)
  const today = eatDate(new Date());
  const when = Object.fromEntries(data.payments.map((p) => [p.id, formatWhenEAT(p.occurredAt, today)]));
  return <Inbox data={data} when={when} />;
}

function InboxSkeleton() {
  return (
    <div className="grid items-start gap-(--space-grid) lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" aria-label="Loading payments" aria-busy>
      <div className="flex flex-col gap-px overflow-hidden rounded-(--radius-card) bg-card ring-1 ring-border">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <span className="size-10 animate-pulse rounded-full bg-secondary" />
            <span className="flex flex-1 flex-col gap-2">
              <span className="h-3.5 w-2/3 animate-pulse rounded bg-secondary" />
              <span className="h-3 w-1/2 animate-pulse rounded bg-secondary" />
            </span>
          </div>
        ))}
      </div>
      <div className="hidden h-96 animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border lg:block" />
    </div>
  );
}
