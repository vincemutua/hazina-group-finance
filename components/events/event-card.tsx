import Link from "next/link";
import { CalendarDays, MapPin, Users } from "lucide-react";
import type { EventStatus } from "@/lib/events/status";
import { STATUS_LABEL } from "@/lib/events/status";
import { formatDay, formatKsh } from "@/lib/format";
import { Chip } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import type { EventCardData } from "@/lib/data/events";

export const TYPE_LABEL = { event: "Event", collection: "Collection", registration: "Registration" } as const;

export function StatusChip({ status }: { status: EventStatus }) {
  const tone = status === "current" ? "accent" : status === "postponed" ? "warning" : status === "cancelled" ? "out" : "neutral";
  return <Chip tone={tone}>{STATUS_LABEL[status]}</Chip>;
}

/** Event card (§10.2): name, type, date, status, number paid, amount collected. */
export function EventCard({ e }: { e: EventCardData }) {
  return (
    <Link
      href={`/events/${e.id}`}
      className="group flex h-full min-w-0 flex-col gap-4 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border transition-shadow hover:ring-2 hover:ring-primary/40"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{TYPE_LABEL[e.type]}</p>
          <h3 className="truncate text-base font-semibold group-hover:text-primary">{e.name}</h3>
        </div>
        <StatusChip status={e.status} />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-3.5" /> {formatDay(e.eventDate)}
          {e.originalDate && e.originalDate !== e.eventDate && <span className="line-through opacity-70">{formatDay(e.originalDate, { weekday: false, year: false })}</span>}
        </span>
        {e.venue && (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-3.5" /> {e.venue}
          </span>
        )}
      </div>
      <div className="mt-auto flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Collected</p>
          <Money cents={e.totals.collected} decimals={false} className="text-2xl" />
        </div>
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground tabular">
          <Users className="size-4" /> {e.totals.paidCount} paid ·{" "}
          {e.amountPerPerson === 0 && e.type === "event" ? "free" : `${formatKsh(e.amountPerPerson, { decimals: false })}${e.type === "collection" ? " guide" : " each"}`}
        </p>
      </div>
    </Link>
  );
}
