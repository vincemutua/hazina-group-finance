import { Banknote, Smartphone } from "lucide-react";
import { Money } from "./money";
import { cn } from "@/lib/utils";

type Account = { slug: string; name: string; detail: string | null; balance: number };

/** "VISA card" equivalent: the group wallet and cash on hand as account cards (the Till comes later). */
export function MpesaLines({ accounts }: { accounts: Account[] }) {
  return (
    <section aria-label="Accounts" className="grid gap-(--space-grid) sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      {accounts.map((a) => {
        const cash = a.slug === "cash";
        const Icon = cash ? Banknote : Smartphone;
        return (
          <article
            key={a.slug}
            className={cn(
              "relative flex min-h-36 flex-col justify-between gap-(--space-stack) overflow-hidden rounded-(--radius-card) p-(--space-card) ring-1 ring-border",
              cash
                ? "bg-[radial-gradient(120%_120%_at_100%_0%,var(--accent),var(--card)_60%)]"
                : "bg-[radial-gradient(120%_120%_at_0%_100%,var(--accent),var(--card)_60%)]",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">{cash ? "Cash" : "M-PESA"}</span>
              <Icon className="size-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium">{a.name}</p>
              <Money cents={a.balance} className="text-2xl" />
              {a.detail && <p className="mt-1 text-xs text-muted-foreground">{a.detail}</p>}
            </div>
          </article>
        );
      })}
    </section>
  );
}
