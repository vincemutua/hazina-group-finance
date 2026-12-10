import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getActivityDetail } from "@/lib/data/activities";
import { PageHeader } from "@/components/dashboard/page-header";
import { ActivityForm } from "@/components/activities/activity-form";

export const metadata: Metadata = { title: "Edit activity" };

export default function EditActivityPage({ params }: PageProps<"/activities/[id]/edit">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-(--space-stack)">
      <Suspense fallback={<div className="h-[40rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading form" />}>
        <EditLoader params={params} />
      </Suspense>
    </div>
  );
}

async function EditLoader({ params }: { params: PageProps<"/activities/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  const d = Number.isInteger(id) && id > 0 ? await getActivityDetail(id) : null;
  if (!d) notFound();
  const a = d.status.activity;
  return (
    <>
      <PageHeader title={`Edit ${a.name}`} back={{ href: `/activities/${a.id}`, label: a.name }} />
      {a.status === "closed" ? (
        <p className="rounded-(--radius-card) bg-card p-(--space-card) text-sm text-muted-foreground ring-1 ring-border">
          This activity is closed. Reopen it to make changes.
        </p>
      ) : (
        <ActivityForm
          today={d.today}
          feeLocked={d.feeLocked}
          initial={{
            id: a.id,
            kind: a.kind,
            name: a.name,
            venue: a.venue,
            activityDate: a.activityDate,
            collectionStart: a.collectionStart,
            deadline: a.deadline,
            feePerMember: a.feePerMember,
            expectedHeadcount: a.expectedHeadcount,
            churchSupportAmount: a.churchSupportAmount,
            services: d.services.map((s) => ({
              id: s.id,
              name: s.name,
              basis: s.basis,
              plannedAmount: s.plannedAmount,
              note: s.note,
              supplier: s.supplier,
              locked: (d.status.budget.find((b) => b.id === s.id)?.spent ?? 0) > 0,
            })),
          }}
        />
      )}
    </>
  );
}
