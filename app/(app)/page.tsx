import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <PageHeader title="Home" description="What matters right now." />;
}
