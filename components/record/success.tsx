"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";

/** The tick when an entry is recorded (§10.4), with the next steps. */
export function Recorded({ title, detail, onAgain }: { title: string; detail: React.ReactNode; onAgain: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-(--radius-card) bg-card px-(--space-card) py-10 text-center ring-1 ring-border" role="status">
      <span className="grid size-16 animate-in place-items-center rounded-full bg-primary text-primary-foreground duration-300 zoom-in-50 fade-in">
        <Check className="size-8" strokeWidth={3} />
      </span>
      <div>
        <p className="text-lg font-bold">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onAgain} className={buttonPrimary}>
          Record another
        </button>
        <Link href="/kitty" className={buttonQuiet}>
          Open the kitty
        </Link>
      </div>
    </div>
  );
}
