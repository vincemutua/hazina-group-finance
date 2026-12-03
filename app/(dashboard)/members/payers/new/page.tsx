import type { Metadata } from "next";
import { Suspense } from "react";
import { getMemberOptions } from "@/lib/data/members";
import { PageHeader } from "@/components/dashboard/page-header";
import { PayerForm } from "@/components/members/payer-form";

export const metadata: Metadata = { title: "Add payer" };

export default function NewPayerPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <PageHeader
        title="Add payer"
        description="A parent, guardian or relative who pays for one or more members."
        back={{ href: "/members", label: "Members" }}
      />
      <Suspense fallback={<div className="h-[32rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading form" />}>
        <PayerLoader />
      </Suspense>
    </div>
  );
}

async function PayerLoader() {
  return <PayerForm members={await getMemberOptions()} />;
}
