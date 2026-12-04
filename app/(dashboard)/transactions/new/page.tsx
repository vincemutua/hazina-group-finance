import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { getEntryOptions } from "@/lib/data/entries";
import { eatLocal } from "@/lib/data/time";
import { EntryForm } from "@/components/entries/entry-form";

export const metadata: Metadata = { title: "Add entry" };

export default function NewEntryPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <div>
        <Link href="/transactions" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> To sort
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Add entry</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A payment (M-PESA, cash or church support) or an expense. Paste one or several M-PESA messages to fill it in.{" "}
          <Link href="/transactions/deposit" className="font-medium text-foreground underline underline-offset-4">Deposited cash?</Link>{" "}
          <Link href="/transactions/import" className="font-medium text-foreground underline underline-offset-4">Import a spreadsheet</Link>
        </p>
      </div>
      <Suspense fallback={<div className="h-[36rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading form" />}>
        <EntryLoader />
      </Suspense>
    </div>
  );
}

async function EntryLoader() {
  const options = await getEntryOptions(); // signed-in check + request time
  // Current East Africa Time, for the date and time defaults.
  return <EntryForm options={options} now={eatLocal(new Date())} />;
}
