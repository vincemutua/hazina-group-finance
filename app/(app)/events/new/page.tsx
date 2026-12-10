import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";
import { EventForm } from "@/components/events/event-form";

export const metadata: Metadata = { title: "Add event" };

export default function NewEventPage() {
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title="Add event" back={{ href: "/events", label: "Events" }} />
      <EventForm />
    </div>
  );
}
