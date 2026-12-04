import type { Metadata } from "next";
import { PageHeader } from "@/components/dashboard/page-header";
import { ImportForm } from "@/components/import/import-form";

export const metadata: Metadata = { title: "Import a spreadsheet" };

export default function ImportPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <PageHeader
        title="Import a spreadsheet"
        description="For one-off backfills: the member list, payers, or past transactions kept elsewhere (e.g. Google Sheets, downloaded as CSV). Everyday entries go under Add entry."
        back={{ href: "/transactions/new", label: "Add entry" }}
      />
      <ImportForm />
    </div>
  );
}
