import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";

export const metadata: Metadata = { title: "Record" };

export default function Page() {
  return <PageHeader title="Record" description="Paste an M-PESA SMS for money in or money out." />;
}
