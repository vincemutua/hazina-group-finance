import type { Metadata } from "next";
import { ComingSoon } from "@/components/dashboard/coming-soon";

export const metadata: Metadata = { title: "Members" };

export default function Page() {
  return (
    <ComingSoon
      title="Members"
      phase="Phase 3 · Manual entry"
      description="Add members and link the payers who pay for them (themselves, parents, guardians, siblings)."
    />
  );
}
