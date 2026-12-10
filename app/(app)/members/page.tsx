import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";

export const metadata: Metadata = { title: "Members" };

export default function Page() {
  return <PageHeader title="Members" description="The people list, built from registration." />;
}
