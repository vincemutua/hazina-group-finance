import type { Metadata } from "next";
import { ComingSoon } from "@/components/dashboard/coming-soon";

export const metadata: Metadata = { title: "Collections" };

export default function Page() {
  return (
    <ComingSoon
      title="Collections"
      phase="Phase 2 · Data and sorting"
      description="The To sort inbox: pick who each payment is for and what it's for, split it across members, and confirm. Suggestions come from remembered payer → member links."
    />
  );
}
