import Link from "next/link";
import { BentoCard } from "./bento-card";
import { formatKsh, initials } from "@/lib/format";

type QueueItem = { id: string; party: string; amount: number; when: string };

/** "Quick transfer" equivalent: recent unmatched payers, tap to assign. */
export function ToSortQueue({ items }: { items: QueueItem[] }) {
  return (
    <BentoCard
      title={
        <span className="flex items-center gap-2">
          To sort
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground tabular">
            {items.length}
          </span>
        </span>
      }
      href="/transactions"
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">All payments are sorted.</p>
      ) : (
        <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {items.map((item) => (
            <li key={item.id} className="snap-start">
              <Link
                href={`/transactions?payment=${item.id}`}
                className="flex w-[5.5rem] flex-col items-center gap-2 rounded-2xl p-2 text-center transition-colors hover:bg-accent focus-visible:bg-accent"
              >
                <span className="grid size-14 place-items-center rounded-full bg-secondary text-base font-semibold ring-2 ring-primary/40">
                  {initials(item.party)}
                </span>
                <span className="w-full truncate text-xs font-medium" title={item.party}>
                  {item.party}
                </span>
                <span className="text-xs text-muted-foreground tabular">
                  {formatKsh(item.amount, { decimals: false })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/transactions"
        className="mt-auto inline-flex h-11 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        Sort payments
      </Link>
    </BentoCard>
  );
}
