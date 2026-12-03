import { UserCheck } from "lucide-react";
import { BentoCard } from "./bento-card";
import { Money } from "./money";
import { formatKsh } from "@/lib/format";

/** "Savings" equivalent (requirements §9): registration this year, members registered and amount. */
export function RegistrationCard({ registration }: { registration: { name: string; fee: number; members: number; amount: number } | null }) {
  return (
    <BentoCard title={registration?.name ?? "Registration"} href="/activities">
      {registration ? (
        <>
          <div className="flex items-end justify-between gap-4">
            <p>
              <span className="text-3xl font-semibold tracking-tight tabular">{registration.members}</span>
              <span className="ml-1.5 text-sm text-muted-foreground">members registered</span>
            </p>
            <span className="grid size-11 place-items-center rounded-2xl bg-secondary">
              <UserCheck className="size-5 text-primary" />
            </span>
          </div>
          <p className="text-sm text-muted-foreground tabular">
            <Money cents={registration.amount} className="text-sm font-medium text-foreground" decimalsClassName="hidden" /> collected · {formatKsh(registration.fee, { decimals: false })} each
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No registration set up for this year yet.</p>
      )}
    </BentoCard>
  );
}
