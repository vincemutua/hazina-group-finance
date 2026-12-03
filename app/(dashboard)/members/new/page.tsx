import type { Metadata } from "next";
import { PageHeader } from "@/components/dashboard/page-header";
import { MemberForm } from "@/components/members/member-form";

export const metadata: Metadata = { title: "Add member" };

export default function NewMemberPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <PageHeader title="Add member" description="A youth in the group. Members who pay registration form the year's roster." back={{ href: "/members", label: "Members" }} />
      <MemberForm />
    </div>
  );
}
