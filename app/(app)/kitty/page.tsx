import type { Metadata } from "next";
import { PageHeader } from "@/components/cards/card";

export const metadata: Metadata = { title: "Kitty" };

export default function Page() {
  return <PageHeader title="Kitty" description="Every shilling in and out." />;
}
