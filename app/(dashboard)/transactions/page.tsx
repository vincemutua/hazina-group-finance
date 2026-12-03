import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { getInbox } from "@/lib/data/inbox";
import { eatDate } from "@/lib/data/time";
import { formatWhenEAT } from "@/lib/format";
import { Inbox } from "@/components/inbox/inbox";

export const metadata: Metadata = { title: "To sort" };

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">To sort</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Who sent it, which members it&apos;s for, and what for. Hazina suggests; you confirm.
          </p>
        </div>
        <Link
          href="/transactions/new"
          className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="size-4" /> Add entry
        </Link>
      </div>
      <Suspense fallback={<InboxSkeleton />}>
        <InboxLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function InboxLoader({ searchParams }: { searchParams: PageProps<"/transactions">["searchParams"] }) {
  const [data, params] = await Promise.all([getInbox(), searchParams]); // request-time, signed-in only
  // ?payment=123 opens that payment first (used after "Add entry").
  const focus = Number(Array.isArray(params.payment) ? params.payment[0] : params.payment) || null;
  const today = eatDate(new Date());
  const when = Object.fromEntries(data.payments.map((p) => [p.id, formatWhenEAT(p.occurredAt, today)]));
  return <Inbox data={data} when={when} focusId={focus} />;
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
