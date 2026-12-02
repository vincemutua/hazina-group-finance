import type { Metadata } from "next";
import { ComingSoon } from "@/components/dashboard/coming-soon";

export const metadata: Metadata = { title: "Members" };

export default function Page() {
  return (
    <ComingSoon
      title="Members"
      phase="Phase 2 · Data and sorting"
      description="Members are built up one payment at a time from the To sort inbox, with their linked payers (parents, guardians, relatives)."
    />
  );
}
