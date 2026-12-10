import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getEventDetail } from "@/lib/data/events";
import { PageHeader, Skeleton } from "@/components/cards/card";
import { EventForm } from "@/components/events/event-form";
import { centsToInput } from "@/lib/format";

export const metadata: Metadata = { title: "Edit event" };

export default function EditEventPage({ params }: PageProps<"/events/[id]/edit">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 max-w-2xl" />}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/events/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  const d = Number.isInteger(id) && id > 0 ? await getEventDetail(id) : null;
  if (!d || d.event.type === "registration") notFound();
  const e = d.event;
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title={`Edit ${e.name}`} back={{ href: `/events/${e.id}`, label: e.name }} />
      <EventForm
        id={e.id}
        initial={{ type: e.type as "event" | "collection", name: e.name, venue: e.venue ?? "", eventDate: e.eventDate, amountPerPerson: centsToInput(e.amountPerPerson) }}
        amountLocked={e.type === "event" && d.totals.payments > 0}
      />
    </div>
  );
}
