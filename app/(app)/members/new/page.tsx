import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/cards/card";
import { PersonForm } from "@/components/members/person-form";

export const metadata: Metadata = { title: "Add person" };

export default function NewPersonPage() {
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title="Add person" back={{ href: "/members", label: "Members" }} description="Members are usually added when they pay. Use this for patrons, matrons, or anyone not on the list yet." />
      <Card className="max-w-xl">
        <PersonForm />
      </Card>
    </div>
  );
}
