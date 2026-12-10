"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardPaste, Info } from "lucide-react";
import { parseMpesaSms, SMS_KIND_LABEL, type ParsedSms } from "@/lib/sms/parse";
import type { RecordOptions } from "@/lib/data/record";
import { formatKsh } from "@/lib/format";
import { Segmented } from "@/components/forms/controls";
import { MoneyInForm } from "./money-in-form";
import { MoneyOutForm } from "./money-out-form";

/**
 * + Record (§9): paste the M-PESA SMS and Hazina reads it; money in or money out follows from
 * the message. If it isn't recognised, the same form is filled in by hand.
 */
export function RecordClient({ options, initial }: { options: RecordOptions; initial: "in" | "out" }) {
  const [tab, setTab] = useState<"in" | "out">(initial);
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<{ sms: ParsedSms; n: number } | null>(null);

  function read(value: string) {
    setText(value);
    if (!value.trim()) return setParsed(null);
    const sms = parseMpesaSms(value);
    setParsed((p) => ({ sms, n: (p?.n ?? 0) + 1 }));
    if (sms.direction === "out" || sms.kind === "deposit") setTab(sms.kind === "deposit" ? "in" : "out");
    else if (sms.direction === "in") setTab("in");
  }

  const s = parsed?.sms;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-(--space-grid)">
      <section className="flex flex-col gap-3 rounded-(--radius-card) bg-hero p-(--space-card) text-hero-foreground ring-1 ring-hero-border">
        <label htmlFor="sms" className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardPaste className="size-4 text-hero-accent" /> Paste the M-PESA SMS
        </label>
        <textarea
          id="sms"
          value={text}
          onChange={(e) => read(e.target.value)}
          rows={3}
          placeholder="TLC4H2X9QZ Confirmed. You have received Ksh1,200.00 from JANE WANJIKU 0712***678 on 2/12/26 at 9:14 AM…"
          className="w-full resize-none rounded-(--radius-inner) bg-hero-foreground/8 px-3.5 py-3 text-sm text-hero-foreground ring-1 ring-hero-foreground/15 outline-none placeholder:text-hero-silver/70 focus:ring-2 focus:ring-hero-accent"
        />
        {s && (
          <p className="text-xs text-hero-silver" aria-live="polite">
            {s.kind === "unknown" && !s.amount ? (
              "Not recognised: type the details into the form below."
            ) : (
              <>
                <span className="font-semibold text-hero-foreground">{SMS_KIND_LABEL[s.kind]}</span>
                {s.amount != null && ` · ${formatKsh(s.amount)}`}
                {s.party && ` · ${s.party}`}
                {s.receipt && ` · ${s.receipt}`}
                {s.fee ? ` · charge ${formatKsh(s.fee)}` : ""} — check the form below.
              </>
            )}
          </p>
        )}
      </section>

      {s?.kind === "deposit" ? (
        <p className="flex items-start gap-2 rounded-(--radius-card) bg-card p-(--space-card) text-sm ring-1 ring-border">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            This SMS is a cash deposit to the line, not new money. Record it under{" "}
            <Link href="/kitty#cash" className="font-medium text-primary underline-offset-4 hover:underline">
              Kitty → Cash on hand
            </Link>
            .
          </span>
        </p>
      ) : (
        <>
          <Segmented
            label="Money in or out"
            value={tab}
            onChange={setTab}
            options={[
              { value: "in", label: <span className="text-money-in">+ Money in</span> },
              { value: "out", label: <span className="text-money-out">− Money out</span> },
            ]}
            className="w-full sm:max-w-sm"
          />
          {tab === "in" ? <MoneyInForm options={options} parsed={parsed} /> : <MoneyOutForm options={options} parsed={parsed} />}
        </>
      )}
    </div>
  );
}
