import type { Metadata } from "next";
import { ComingSoon } from "@/components/dashboard/coming-soon";

export const metadata: Metadata = { title: "Sales" };

export default function Page() {
  return (
    <ComingSoon
      title="Sales"
      phase="Phase 6 · Daraja"
      description="Live Till sales from the Daraja C2B callback, daily totals, and Sales → General transfers with their fees."
    />
  );
}
