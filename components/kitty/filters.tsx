"use client";

import { useRouter } from "next/navigation";
import { formatMonth } from "@/lib/format";
import { PURPOSE_LABEL, PURPOSES } from "@/lib/validation/schemas";
import type { KittyFilters } from "@/lib/data/kitty";
import { inputClass, Segmented } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

/** All / In / Out · month · event or collection · source, in one row (§9.2). */
export function KittyFilterBar({ f, months, events }: { f: KittyFilters; months: string[]; events: { id: number; name: string }[] }) {
  const router = useRouter();
  const go = (patch: Partial<KittyFilters>) => {
    const next = { ...f, ...patch };
    if (patch.dir === "out") next.source = "";
    const s = new URLSearchParams();
    if (next.dir !== "all") s.set("dir", next.dir);
    if (next.month) s.set("month", next.month);
    if (next.event) s.set("event", String(next.event));
    if (next.source) s.set("source", next.source);
    const q = s.toString();
    router.push(q ? `/kitty?${q}` : "/kitty", { scroll: false });
  };
  const select = cn(inputClass, "h-9 w-auto min-w-0 rounded-full pr-8 text-sm");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Direction"
        value={f.dir}
        onChange={(dir) => go({ dir })}
        options={[
          { value: "all", label: "All" },
          { value: "in", label: "In" },
          { value: "out", label: "Out" },
        ]}
        className="[&_button]:h-7 [&_button]:px-3"
      />
      <select aria-label="Month" value={f.month} onChange={(e) => go({ month: e.target.value })} className={select}>
        <option value="">Every month</option>
        {months.map((m) => (
          <option key={m} value={m}>
            {formatMonth(m)}
          </option>
        ))}
      </select>
      <select aria-label="Event or collection" value={f.event ?? ""} onChange={(e) => go({ event: Number(e.target.value) || null })} className={cn(select, "max-w-52")}>
        <option value="">Every event</option>
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
      {f.dir !== "out" && (
        <select aria-label="Source" value={f.source} onChange={(e) => go({ source: e.target.value as KittyFilters["source"] })} className={select}>
          <option value="">Every source</option>
          {PURPOSES.map((p) => (
            <option key={p} value={p}>
              {PURPOSE_LABEL[p]}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
