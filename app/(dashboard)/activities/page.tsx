import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { getActivitiesList, type ActivityListItem } from "@/lib/data/activities";
import { formatCalendarDay, formatKsh } from "@/lib/format";
import { PageHeader, PageSkeleton, headerButton } from "@/components/dashboard/page-header";
import { CollectionMeter, PhaseBadge } from "@/components/activities/phase-badge";

export const metadata: Metadata = { title: "Activities" };

export default function ActivitiesPage() {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader title="Activities" description="Registration and every activity the group collects for: fee, deadline, budget and who has paid.">
        <Link href="/activities/new" className={headerButton}>
          <Plus className="size-4" /> New activity
        </Link>
      </PageHeader>
      <Suspense fallback={<PageSkeleton label="Loading activities" rows={4} />}>
        <ActivitiesLoader />
      </Suspense>
    </div>
  );
}

async function ActivitiesLoader() {
  const { items, today } = await getActivitiesList(); // signed-in check + request time
  const open = items.filter((a) => a.phase !== "closed");
  const closed = items.filter((a) => a.phase === "closed").reverse();
  if (!items.length)
    return (
      <p className="rounded-(--radius-card) bg-card p-(--space-card) text-sm text-muted-foreground ring-1 ring-border">
        No activities yet. Start with this year&apos;s registration.
      </p>
    );
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <Group title="Open" items={open} today={today} empty="Nothing open. Create the next activity." />
      {closed.length > 0 && <Group title="Closed" items={closed} today={today} />}
    </div>
  );
}

function Group({ title, items, today, empty }: { title: string; items: ActivityListItem[]; today: string; empty?: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      {items.length === 0 && empty && <p className="text-sm text-muted-foreground">{empty}</p>}
      <ul className="grid gap-(--space-grid) md:grid-cols-2">
        {items.map((a) => (
          <li key={a.id}>
            <ActivityCard a={a} today={today} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function daysLabel(deadline: string, today: string) {
  const days = Math.round((Date.parse(deadline) - Date.parse(today)) / 86_400_000);
  if (days < 0) return `deadline passed ${formatCalendarDay(deadline, { weekday: false })}`;
  if (days === 0) return "deadline today";
  return `${days} day${days === 1 ? "" : "s"} to deadline`;
}

function ActivityCard({ a, today }: { a: ActivityListItem; today: string }) {
  return (
    <Link
      href={`/activities/${a.id}`}
      className="flex h-full flex-col gap-3 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border transition-colors hover:bg-accent/40"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{a.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {a.kind === "registration" ? "Yearly registration" : formatCalendarDay(a.activityDate)}
            {a.venue ? ` · ${a.venue}` : ""} · {formatKsh(a.fee, { decimals: false })} per member
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1">
          <PhaseBadge phase={a.phase} />
          <ChevronRight className="size-4 text-muted-foreground" />
        </span>
      </div>
      {a.phase === "closed" ? (
        <p className="text-sm tabular">
          Collected {formatKsh(a.collected, { decimals: false })} · spent {formatKsh(a.spent, { decimals: false })} ·{" "}
          <span className={(a.resultToKitty ?? 0) >= 0 ? "text-success" : "text-destructive"}>
            {(a.resultToKitty ?? 0) >= 0 ? "+" : "−"}
            {formatKsh(Math.abs(a.resultToKitty ?? 0), { decimals: false })} to the kitty
          </span>
        </p>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3 text-sm tabular">
            <span>
              <span className="font-semibold">{formatKsh(a.collected, { decimals: false })}</span>
              {a.expected > 0 && <span className="text-muted-foreground"> / {formatKsh(a.expected, { decimals: false })}</span>}
            </span>
            <span className="text-xs text-muted-foreground">{a.participants ? `${a.paid} of ${a.participants} paid` : "No participants yet"}</span>
          </div>
          <CollectionMeter collected={a.collected} expected={a.expected} label={a.name} />
          <p className="text-xs text-muted-foreground">
            {a.phase === "planned"
              ? `Collection starts ${formatCalendarDay(a.collectionStart, { weekday: false })} · deadline ${formatCalendarDay(a.deadline, { weekday: false })}`
              : daysLabel(a.deadline, today)}
          </p>
        </>
      )}
    </Link>
  );
}
