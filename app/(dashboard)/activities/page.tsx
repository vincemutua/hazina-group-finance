import type { Metadata } from "next";
import { ComingSoon } from "@/components/dashboard/coming-soon";

export const metadata: Metadata = { title: "Activities" };

export default function Page() {
  return (
    <ComingSoon
      title="Activities"
      phase="Phase 3–4 · Manual entry, activity status"
      description="Activity fees and a live Paid / Owing list per member, including instalments, credits and refunds."
    />
  );
}
