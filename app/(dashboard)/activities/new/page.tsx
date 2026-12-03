import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { eatDate } from "@/lib/data/time";
import { PageHeader } from "@/components/dashboard/page-header";
import { ActivityForm } from "@/components/activities/activity-form";

export const metadata: Metadata = { title: "New activity" };

export default function NewActivityPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-(--space-stack)">
      <PageHeader
        title="New activity"
        description="Name, dates and the amount per member. Add a budget to have the amount worked out for you."
        back={{ href: "/activities", label: "Activities" }}
      />
      <Suspense fallback={<div className="h-[40rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading form" />}>
        <NewLoader />
      </Suspense>
    </div>
  );
}

async function NewLoader() {
  await connection(); // today's date at request time, not build time
  return <ActivityForm today={eatDate(new Date())} />;
}
