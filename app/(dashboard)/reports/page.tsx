import type { Metadata } from "next";
import { ComingSoon } from "@/components/dashboard/coming-soon";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  return (
    <ComingSoon
      title="Reports"
      phase="Phase 5 · Reports"
      description="The monthly one-page summary for the leaders' meeting, detail pages, PDF and Excel export, and the handover report."
    />
  );
}
