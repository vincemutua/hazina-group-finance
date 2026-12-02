"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Inbox as InboxIcon, Sparkles, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/names";
import { formatKsh, initials } from "@/lib/format";
import type { InboxData, InboxPayment } from "@/lib/data/inbox-core";
import { sortPayment, unsortPayment } from "@/lib/inbox/actions";
import { Money } from "@/components/dashboard/money";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Sorter } from "./sorter";
import { toInput, type Line } from "./model";

const isDesktop = () => typeof window !== "undefined" && window.matchMedia("(min-width: 64rem)").matches;

export function Inbox({ data, when, focusId = null }: { data: InboxData; when: Record<number, string>; focusId?: number | null }) {
  // Sorted payments disappear at once; the server list catches up after refresh().
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const payments = data.payments.filter((p) => !hidden.has(p.id));
  const focused = focusId != null && payments.some((p) => p.id === focusId) ? focusId : null;
  const [selectedId, setSelectedId] = useState<number | null>(focused ?? payments[0]?.id ?? null);
  // Arriving from "Add entry" on a phone: open the new payment straight away.
  const [sheetOpen, setSheetOpen] = useState(() => focused != null && typeof window !== "undefined" && !isDesktop());

  const selected = payments.find((p) => p.id === selectedId) ?? payments[0] ?? null;
  const waiting = payments.reduce((s, p) => s + p.amount, 0);

  const open = (id: number) => {
    setSelectedId(id);
    if (!isDesktop()) setSheetOpen(true);
  };

  const confirm = async (payment: InboxPayment, payerId: number | null, lines: Line[]) => {
    const result = await sortPayment(toInput(payment.id, payerId, lines));
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    const index = payments.findIndex((p) => p.id === payment.id);
    const next = payments[index + 1] ?? payments[index - 1] ?? null;
    setHidden((h) => new Set(h).add(payment.id));
    setSelectedId(next?.id ?? null);
    if (!next) setSheetOpen(false);
    toast.success(`Sorted ${titleCase(payment.senderName || "payment")} · ${formatKsh(payment.amount, { decimals: false })}`, {
      action: {
        label: "Undo",
        onClick: async () => {
          const undo = await unsortPayment(payment.id);
          if (!undo.ok) return toast.error(undo.error);
          setHidden((h) => {
            const copy = new Set(h);
            copy.delete(payment.id);
            return copy;
          });
          setSelectedId(payment.id);
        },
      },
    });
    return true;
  };

  if (!payments.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-(--radius-card) bg-card px-6 py-16 text-center ring-1 ring-border">
        <span className="grid size-12 place-items-center rounded-full bg-success/15 text-success">
          <InboxIcon className="size-5" />
        </span>
        <p className="text-lg font-semibold">All sorted</p>
        <p className="max-w-sm text-sm text-muted-foreground">New M-PESA payments land here. Each one you sort teaches Hazina who pays for whom.</p>
        <Link href="/collections/new" className="mt-2 text-sm font-medium text-primary underline-offset-4 hover:underline">Add cash or a missed payment</Link>
      </div>
    );
  }

  const sorter = (p: InboxPayment) => (
    <Sorter key={p.id} payment={p} when={when[p.id]} data={data} onConfirm={(payerId, lines) => confirm(p, payerId, lines)} />
  );

  return (
    <div className="flex flex-col gap-(--space-stack)">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{payments.length} {payments.length === 1 ? "payment" : "payments"}</span>
        {" · "}
        {formatKsh(waiting, { decimals: false })} waiting
      </p>

      <div className="grid items-start gap-(--space-grid) lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <ul className="flex flex-col overflow-hidden rounded-(--radius-card) bg-card ring-1 ring-border" aria-label="Payments to sort">
          {payments.map((p) => {
            const s = p.suggestion;
            const payerKey = s.selectedPayerId ? String(s.selectedPayerId) : "new";
            const top = s.plans[payerKey]?.[0];
            const known = s.selectedPayerId != null;
            const active = selected?.id === p.id;
            return (
              <li key={p.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => open(p.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent",
                    active && "lg:bg-accent",
                  )}
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold">
                    {initials(titleCase(p.senderName || "?"))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium">{titleCase(p.senderName || "Unknown sender")}</span>
                      <Money cents={p.amount} className="shrink-0 text-base" showCurrency={false} />
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                      {top ? (
                        <>
                          <Sparkles className={cn("size-3.5 shrink-0", top.confidence === "high" ? "text-success" : top.confidence === "medium" ? "text-amber-600 dark:text-amber-400" : "")} />
                          <span className="truncate">{top.label}</span>
                        </>
                      ) : known ? (
                        <span className="truncate">Known payer · no suggestion</span>
                      ) : (
                        <>
                          <UserPlus className="size-3.5 shrink-0" />
                          <span className="truncate">New payer</span>
                        </>
                      )}
                      <span className="ml-auto shrink-0 text-xs">{when[p.id]}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Desktop: the sorter sits beside the list. */}
        {selected && (
          <section aria-label="Sort payment" className="sticky top-24 hidden rounded-(--radius-card) bg-card p-(--space-card) pb-0 ring-1 ring-border lg:block">
            {sorter(selected)}
          </section>
        )}
      </div>

      {/* Phone: the sorter opens as a full-height sheet; confirming moves to the next payment. */}
      <Sheet open={sheetOpen && !!selected} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="h-[94dvh] gap-0 overflow-y-auto rounded-t-(--radius-card) p-(--space-card) pb-0 lg:hidden">
          <SheetTitle className="sr-only">Sort payment</SheetTitle>
          <SheetDescription className="sr-only">Pick who sent it, who it&apos;s for and what it&apos;s for, then confirm.</SheetDescription>
          {selected && sorter(selected)}
        </SheetContent>
      </Sheet>
    </div>
  );
}
