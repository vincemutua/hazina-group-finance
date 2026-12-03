"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LoaderCircle } from "lucide-react";
import { addMember } from "@/lib/members/actions";
import { cardClass, chip, inputClass, primaryButton } from "@/components/forms/styles";

export function MemberForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [paysForSelf, setPaysForSelf] = useState(false);
  const [mpesaName, setMpesaName] = useState("");
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const submit = (e: React.FormEvent, another: boolean) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await addMember({
        fullName,
        phone: phone || null,
        paysForSelf: paysForSelf ? { name: mpesaName || fullName, phone: phone || null } : null,
      });
      if (!result.ok) {
        setError({ field: result.field, message: result.error });
        toast.error(result.error);
        return;
      }
      toast.success(`${fullName.trim()} added`);
      if (another) {
        setFullName("");
        setPhone("");
        setPaysForSelf(false);
        setMpesaName("");
        setError(null);
      } else router.push("/members");
    });
  };

  return (
    <form onSubmit={(e) => submit(e, false)} className={cardClass} noValidate>
      <div className="flex flex-col gap-2">
        <label htmlFor="fullName" className="text-sm font-medium">Full name</label>
        <input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Brian Kamau Mwangi" autoComplete="off" aria-invalid={error?.field === "fullName" || undefined} className={inputClass} />
        {error?.field === "fullName" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="phone" className="text-sm font-medium">Phone <span className="font-normal text-muted-foreground">(optional)</span></label>
        <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0712 345 678" autoComplete="off" className={inputClass} />
        <p className="text-xs text-muted-foreground">Stored as 0712***678, like M-PESA statements.</p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Who pays for this member?</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!paysForSelf} onClick={() => setPaysForSelf(false)} className={chip(!paysForSelf)}>A parent or guardian</button>
          <button type="button" aria-pressed={paysForSelf} onClick={() => setPaysForSelf(true)} className={chip(paysForSelf)}>Pays for themselves</button>
        </div>
        <p className="text-xs text-muted-foreground">
          {paysForSelf
            ? "Their own M-PESA payments will be recognised and suggested for them."
            : "Link the parent or guardian with Add payer, or answer the question the first time they pay."}
        </p>
      </fieldset>

      {paysForSelf && (
        <div className="flex flex-col gap-2">
          <label htmlFor="mpesaName" className="text-sm font-medium">Name on M-PESA <span className="font-normal text-muted-foreground">(if different)</span></label>
          <input id="mpesaName" value={mpesaName} onChange={(e) => setMpesaName(e.target.value)} placeholder={fullName ? fullName.toUpperCase() : "As it shows on M-PESA messages"} autoComplete="off" aria-invalid={error?.field === "payerName" || undefined} className={inputClass} />
          {error?.field === "payerName" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
        </div>
      )}

      {error && !["fullName", "payerName"].includes(error.field ?? "") && <p className="text-sm text-destructive" role="alert">{error.message}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={pending} className={`${primaryButton} sm:flex-1`}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} Save member
        </button>
        <button type="button" disabled={pending} onClick={(e) => submit(e, true)} className="flex h-12 items-center justify-center rounded-full px-6 text-sm font-medium ring-1 ring-border transition-colors hover:bg-accent disabled:opacity-50">
          Save and add another
        </button>
      </div>
    </form>
  );
}
