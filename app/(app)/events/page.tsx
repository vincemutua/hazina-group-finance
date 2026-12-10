import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";

export const metadata: Metadata = { title: "Events" };

export default function Page() {
  return <PageHeader title="Events" description="Current, upcoming and past." />;
}
