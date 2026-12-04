import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileSpreadsheet, Plus, UserPlus } from "lucide-react";
import { getMembersData } from "@/lib/data/members";
import { PageHeader, PageSkeleton, headerButton, headerButtonQuiet } from "@/components/dashboard/page-header";
import { MembersList } from "@/components/members/members-list";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage() {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader title="Members" description="The youth in the group, and the payers (parents, guardians, relatives) who pay for them.">
        <Link href="/transactions/import" className={headerButtonQuiet}>
          <FileSpreadsheet className="size-4" /> Import
        </Link>
        <Link href="/members/payers/new" className={headerButtonQuiet}>
          <UserPlus className="size-4" /> Add payer
        </Link>
        <Link href="/members/new" className={headerButton}>
          <Plus className="size-4" /> Add member
        </Link>
      </PageHeader>
      <Suspense fallback={<PageSkeleton label="Loading members" />}>
        <MembersLoader />
      </Suspense>
    </div>
  );
}

async function MembersLoader() {
  const data = await getMembersData(); // signed-in check + request time
  return <MembersList data={data} />;
}
