import type { Metadata } from "next";
import { Suspense } from "react";
import { getRecordOptions } from "@/lib/data/record";
import { PageHeader, Skeleton } from "@/components/cards/card";
import { RecordClient } from "@/components/record/record-client";

export const metadata: Metadata = { title: "Record" };

export default function RecordPage({ searchParams }: PageProps<"/record">) {
  return (
    <>
      <div className="mx-auto w-full max-w-3xl">
        <PageHeader title="Record" description="Paste an M-PESA SMS for money in or money out, or type the details." />
      </div>
      <Suspense fallback={<Skeleton className="mx-auto h-96 w-full max-w-3xl" />}>
        <Record searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Record({ searchParams }: { searchParams: PageProps<"/record">["searchParams"] }) {
  const [options, params] = await Promise.all([getRecordOptions(), searchParams]);
  return <RecordClient options={options} initial={params.type === "out" ? "out" : "in"} />;
}
