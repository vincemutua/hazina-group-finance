import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  return <PageHeader title="Reports" description="Number sheets for the leaders' meeting." />;
}
