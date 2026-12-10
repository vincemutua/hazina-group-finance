"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { createEventAction, updateEventAction } from "@/lib/actions/events";
import { eventSchema, type EventForm as EventInput, type EventValues } from "@/lib/validation/schemas";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { Field, FormSection, inputClass, Segmented } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

/** Add or edit an event or collection (§6.1). The event date is the fixed point. */
export function EventForm({ id, initial, amountLocked }: { id?: number; initial?: EventInput; amountLocked?: boolean }) {
  const router = useRouter();
  const form = useForm<EventInput, unknown, EventValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: initial ?? { type: "event", name: "", venue: "", eventDate: "", amountPerPerson: "" },
  });
  const { register, handleSubmit, setValue, watch, formState, setError } = form;
  const errors = formState.errors;
  const type = watch("type");
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  function submit() {
    setServerError(null);
    start(async () => {
      const input = form.getValues();
      const r = id ? await updateEventAction(id, input) : await createEventAction(input);
      if (!r.ok) {
        if (r.field && r.field in input) setError(r.field as keyof EventInput, { message: r.error });
        else setServerError(r.error);
        return;
      }
      router.push(`/events/${r.data.id}`);
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex max-w-2xl flex-col gap-(--space-grid)">
      <FormSection title={id ? "Details" : "New event or collection"}>
        {!id && (
          <Segmented
            label="Type"
            value={type}
            onChange={(v) => setValue("type", v)}
            options={[
              { value: "event", label: "Event" },
              { value: "collection", label: "Collection" },
            ]}
            className="sm:max-w-xs"
          />
        )}
        <p className="-mt-1 text-xs text-muted-foreground">
          {type === "collection" ? "A collection (e.g. mass animation): the amount is a guide, members can give more, patrons can contribute." : "An event (e.g. team building): everyone pays the same amount."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="name" error={errors.name?.message} className="sm:col-span-2">
            <input id="name" {...register("name")} autoComplete="off" placeholder={type === "collection" ? "e.g. Mass animation, March" : "e.g. Team Building 2027"} className={inputClass} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Venue" htmlFor="venue" optional error={errors.venue?.message}>
            <input id="venue" {...register("venue")} autoComplete="off" placeholder="e.g. Ngong Hills" className={inputClass} />
          </Field>
          <Field label="Event date" htmlFor="eventDate" error={errors.eventDate?.message}>
            <input id="eventDate" type="date" {...register("eventDate")} className={inputClass} aria-invalid={!!errors.eventDate} />
          </Field>
          <Field
            label={type === "collection" ? "Guide amount per person (Ksh)" : "Amount per person (Ksh)"}
            htmlFor="amountPerPerson"
            error={errors.amountPerPerson?.message}
            hint={amountLocked ? "People have already paid, so this can't change." : type === "event" ? "0 if the church covers everything; a smaller amount if it covers part." : undefined}
          >
            <input id="amountPerPerson" {...register("amountPerPerson")} inputMode="decimal" placeholder="e.g. 1,200" readOnly={amountLocked} className={cn(inputClass, "tabular")} aria-invalid={!!errors.amountPerPerson} />
          </Field>
        </div>
      </FormSection>
      {serverError && (
        <p className="rounded-(--radius-inner) bg-destructive/10 px-3.5 py-3 text-sm text-destructive" role="alert">
          {serverError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => router.back()} className={buttonQuiet}>
          Cancel
        </button>
        <button type="submit" disabled={pending} className={buttonPrimary}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} {id ? "Save" : "Add"}
        </button>
      </div>
    </form>
  );
}
