"use client";

import { cn } from "@/lib/utils";

export const inputClass =
  "h-11 w-full min-w-0 rounded-(--radius-inner) bg-card px-3.5 text-base ring-1 ring-border outline-none transition-shadow placeholder:text-muted-foreground focus:ring-2 focus:ring-ring aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm disabled:opacity-60";

/** A labelled field with its hint or error underneath. */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  optional,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  error?: string;
  hint?: React.ReactNode;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label} {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

/** Two or three choices side by side (Yes / No, M-PESA / Cash, In / Out). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid auto-cols-fr grid-flow-col gap-1 rounded-full bg-secondary p-1 ring-1 ring-border", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors",
              on ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A wrap of choice chips (what a payment is for, an item). */
export function ChipChoice<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T | "";
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-9 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors",
              on ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:bg-accent",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function FormSection({ title, step, children, className }: { title: string; step?: number; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border", className)}>
      <h2 className="flex items-center gap-2.5 text-sm font-semibold">
        {step != null && <span className="grid size-6 place-items-center rounded-full bg-hero text-xs font-bold text-hero-accent">{step}</span>}
        {title}
      </h2>
      {children}
    </section>
  );
}
