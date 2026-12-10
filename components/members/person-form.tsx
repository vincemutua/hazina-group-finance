"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { createPersonAction, updatePersonAction } from "@/lib/actions/people";
import { personSchema, ROLE_LABEL, ROLES, type PersonForm as PersonInput } from "@/lib/validation/schemas";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { Field, inputClass, Segmented } from "@/components/forms/controls";

/** Add or edit a member, patron or matron. Members usually arrive by paying; this is for the rest. */
export function PersonForm({ id, initial, onDone }: { id?: number; initial?: PersonInput; onDone?: () => void }) {
  const router = useRouter();
  const form = useForm<PersonInput>({ resolver: zodResolver(personSchema), defaultValues: initial ?? { fullName: "", role: "member", phoneMasked: "" } });
  const { register, handleSubmit, setValue, watch, formState, setError } = form;
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const role = watch("role");

  function submit() {
    setServerError(null);
    start(async () => {
      const input = form.getValues();
      const r = id ? await updatePersonAction(id, input) : await createPersonAction(input);
      if (!r.ok) {
        if (r.field && r.field in input) setError(r.field as keyof PersonInput, { message: r.error });
        else setServerError(r.error);
        return;
      }
      if (onDone) {
        onDone();
        router.refresh();
      } else router.push(`/members/${r.data.id}`);
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <Field label="Full name" htmlFor="fullName" error={formState.errors.fullName?.message}>
        <input id="fullName" {...register("fullName")} autoComplete="off" placeholder="e.g. Mary Wanjiku" className={inputClass} aria-invalid={!!formState.errors.fullName} />
      </Field>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Role</p>
        <Segmented label="Role" value={role} onChange={(v) => setValue("role", v)} options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} className="sm:max-w-sm" />
        <p className="text-xs text-muted-foreground">Patrons and matrons only contribute to collections; they pay their own way for events.</p>
      </div>
      <Field label="Phone" htmlFor="phoneMasked" optional hint="As M-PESA shows it, e.g. 0712***678">
        <input id="phoneMasked" {...register("phoneMasked")} autoComplete="off" inputMode="tel" className={inputClass} />
      </Field>
      {serverError && <p className="text-sm text-destructive">{serverError}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => (onDone ? onDone() : router.back())} className={buttonQuiet}>
          Cancel
        </button>
        <button type="submit" disabled={pending} className={buttonPrimary}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} {id ? "Save" : "Add"}
        </button>
      </div>
    </form>
  );
}

/** "Edit" that opens the form in place. */
export function EditPerson({ id, initial }: { id: number; initial: PersonInput }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonQuiet}>
        Edit
      </button>
    );
  return (
    <div className="w-full rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border sm:max-w-lg">
      <PersonForm id={id} initial={initial} onDone={() => setOpen(false)} />
    </div>
  );
}
