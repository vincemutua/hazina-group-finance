import Link from "next/link";
import { Bell } from "lucide-react";

/** Bell in the top bar: the number of payments waiting in the To sort inbox. */
export function BellLink({ count }: { count: number | null }) {
  return (
    <Link
      href="/transactions"
      className="relative grid size-10 place-items-center rounded-full bg-card ring-1 ring-border transition-colors hover:bg-accent"
      aria-label={count == null ? "Payments to sort" : `${count} payments to sort`}
    >
      <Bell className="size-4.5" />
      {count != null && count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
