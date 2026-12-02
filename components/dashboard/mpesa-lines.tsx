import { Smartphone, Store } from "lucide-react";
import { Money } from "./money";
import { cn } from "@/lib/utils";

type Line = { id: string; name: string; detail: string; balance: number };

/** The two M-PESA lines as cards ("VISA card" equivalent). */
export function MpesaLines({ lines }: { lines: Line[] }) {
  return (
    <section aria-label="M-PESA lines" className="grid gap-(--space-grid) sm:grid-cols-2">
      {lines.map((line) => {
        const isTill = line.id === "till";
        const Icon = isTill ? Store : Smartphone;
        return (
          <article
            key={line.id}
            className={cn(
              "relative flex min-h-36 flex-col justify-between gap-(--space-stack) overflow-hidden rounded-(--radius-card) p-(--space-card) ring-1 ring-border",
              isTill
                ? "bg-[radial-gradient(120%_120%_at_100%_0%,var(--accent),var(--card)_60%)]"
                : "bg-[radial-gradient(120%_120%_at_0%_100%,var(--accent),var(--card)_60%)]",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
                M-PESA
              </span>
              <Icon className="size-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium">{line.name}</p>
              <Money cents={line.balance} className="text-2xl" />
              <p className="mt-1 text-xs text-muted-foreground">{line.detail}</p>
            </div>
          </article>
        );
      })}
    </section>
  );
}
