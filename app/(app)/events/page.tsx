import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { listEvents } from "@/lib/data/events";
import type { EventTab } from "@/lib/events/status";
import { buttonPrimary, EmptyState, PageHeader, Skeleton } from "@/components/cards/card";
import { EventCard } from "@/components/events/event-card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Events" };

const TABS: { value: EventTab; label: string }[] = [
  { value: "current", label: "Current" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

export default function EventsPage({ searchParams }: PageProps<"/events">) {
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title="Events" description="Events and collections: who has paid, what was spent, what's left.">
        <Link href="/events/new" className={buttonPrimary}>
          <Plus className="size-4" /> Add event
        </Link>
      </PageHeader>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <EventList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EventList({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  const [all, params] = await Promise.all([listEvents(), searchParams]);
  const asked = TABS.find((t) => t.value === params.tab)?.value;
  const tab = asked ?? (all.some((e) => e.tab === "current") ? "current" : "upcoming");
  const shown = all.filter((e) => e.tab === tab);
  if (tab === "past") shown.reverse(); // most recent first

  return (
    <>
      <nav aria-label="Event tabs" className="flex gap-1 self-start rounded-full bg-secondary p-1 ring-1 ring-border">
        {TABS.map((t) => {
          const n = all.filter((e) => e.tab === t.value).length;
          return (
            <Link
              key={t.value}
              href={`/events?tab=${t.value}`}
              aria-current={t.value === tab ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors",
                t.value === tab ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label} <span className="text-xs text-muted-foreground tabular">{n}</span>
            </Link>
          );
        })}
      </nav>
      {shown.length ? (
        <div className="grid gap-(--space-grid) sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((e) => (
            <EventCard key={e.id} e={e} />
          ))}
        </div>
      ) : (
        <EmptyState
          action={
            tab !== "past" && (
              <Link href="/events/new" className={buttonPrimary}>
                <Plus className="size-4" /> Add event
              </Link>
            )
          }
        >
          {tab === "current" ? "Nothing is running right now." : tab === "upcoming" ? "No upcoming events or collections." : "No past events yet."}
        </EmptyState>
      )}
    </>
  );
}
