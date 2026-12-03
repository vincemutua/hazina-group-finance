"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LoaderCircle } from "lucide-react";
import { addPayer, type PayerEntry } from "@/lib/members/actions";
import type { MemberOption } from "@/lib/data/members";
import { cardClass, chip, inputClass, primaryButton } from "@/components/forms/styles";
import { MemberPicker } from "./member-picker";

const RELATIONSHIPS: { value: PayerEntry["relationship"]; label: string }[] = [
  { value: "parent", label: "Parent" },
  { value: "guardian", label: "Guardian" },
  { value: "sibling", label: "Sibling" },
  { value: "other", label: "Other relative" },
];

export function PayerForm({ members }: { members: MemberOption[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState<PayerEntry["relationship"]>("parent");
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await addPayer({ name, phone: phone || null, relationship, memberIds });
      if (!result.ok) {
        setError({ field: result.field, message: result.error });
        toast.error(result.error);
        return;
      }
      toast.success(`${name.trim().toUpperCase()} linked to ${memberIds.length} member${memberIds.length === 1 ? "" : "s"}`);
      router.push("/members");
    });
  };

  return (
    <form onSubmit={submit} className={cardClass} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="payerName" className="text-sm font-medium">Name on M-PESA</label>
          <input id="payerName" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. GRACE WANJIKU NJOROGE" autoComplete="off" aria-invalid={error?.field === "payerName" || undefined} className={inputClass} />
          {error?.field === "payerName" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="payerPhone" className="text-sm font-medium">Phone <span className="font-normal text-muted-foreground">(optional)</span></label>
          <input id="payerPhone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0722 123 456" autoComplete="off" className={inputClass} />
        </div>
        <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2">
          Payments from this name (and phone) will suggest the members below. The same name and phone again links to the same payer.
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Relationship</legend>
        <div className="flex flex-wrap gap-2">
          {RELATIONSHIPS.map((r) => (
            <button key={r.value} type="button" aria-pressed={relationship === r.value} onClick={() => setRelationship(r.value)} className={chip(relationship === r.value)}>
              {r.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Pays for</legend>
        <MemberPicker members={members} value={memberIds} onChange={setMemberIds} invalid={error?.field === "memberIds"} />
        {error?.field === "memberIds" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
      </fieldset>

      {error && !["payerName", "memberIds"].includes(error.field ?? "") && <p className="text-sm text-destructive" role="alert">{error.message}</p>}

      <button type="submit" disabled={pending} className={primaryButton}>
        {pending && <LoaderCircle className="size-4 animate-spin" />} Save payer
      </button>
    </form>
  );
}
