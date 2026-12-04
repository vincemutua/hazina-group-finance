"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { commitImport, previewImport } from "@/lib/import/actions";
import { TEMPLATES, type ImportKind } from "@/lib/import/templates";
import type { ImportResult } from "@/lib/services/imports";
import { cardClass, chip, primaryButton, secondaryButton } from "@/components/forms/styles";

const KINDS: ImportKind[] = ["members", "payers", "transactions"];

/** Requirements §10.1d: upload a filled template, see every row checked, then import it all at once. */
export function ImportForm() {
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<ImportKind>("members");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = TEMPLATES[kind];

  const send = (save: boolean) =>
    startTransition(async () => {
      if (!file) return setError("Choose a file to upload.");
      const data = new FormData();
      data.set("kind", kind);
      data.set("file", file);
      const r = save ? await commitImport(data) : await previewImport(data);
      if (!r.ok) {
        setError(r.error);
        setResult(null);
        return;
      }
      setError(null);
      setResult(r.result);
      if (save && r.result.saved) {
        toast.success(`Imported ${r.result.results.length} ${t.title.toLowerCase()} row${r.result.results.length === 1 ? "" : "s"}.`);
        setFile(null);
      }
    });

  const pick = (k: ImportKind) => {
    setKind(k);
    setResult(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-(--space-grid)">
      <section className={cardClass}>
        <div role="radiogroup" aria-label="What the file holds" className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => pick(k)} className={chip(kind === k)}>
              {TEMPLATES[k].title}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{t.description}</p>

        <details className="rounded-(--radius-inner) bg-secondary/50 p-3 text-sm ring-1 ring-border">
          <summary className="cursor-pointer font-medium">Columns in this template</summary>
          <dl className="mt-3 grid gap-2">
            {t.columns.map((c) => (
              <div key={c.key} className="grid gap-0.5 sm:grid-cols-[10rem_1fr]">
                <dt className="font-mono text-xs">
                  {c.label}
                  {c.required && <span className="text-destructive"> *</span>}
                </dt>
                <dd className="text-xs text-muted-foreground">{c.help}</dd>
              </div>
            ))}
          </dl>
        </details>

        <a href={`/api/import/template/${kind}`} className={cn(secondaryButton, "self-start")} download>
          <Download className="size-4" /> Download the {t.title.toLowerCase()} template
        </a>

        <div className="flex flex-col gap-2">
          <label htmlFor="file" className="text-sm font-medium">Filled-in file <span className="font-normal text-muted-foreground">(.csv or .xlsx)</span></label>
          <input
            id="file"
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setResult(null);
              setError(null);
            }}
            className="text-sm file:mr-3 file:h-10 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:text-sm file:font-medium"
          />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <button type="button" disabled={pending || !file} onClick={() => send(false)} className={primaryButton}>
          {pending && !result ? <LoaderCircle className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />} Check the file
        </button>
        <p className="-mt-2 text-center text-xs text-muted-foreground">Checking saves nothing. Each row is tested against the same rules as the forms.</p>
      </section>

      {result && <Preview result={result} pending={pending} onImport={() => send(true)} />}
    </div>
  );
}

function Preview({ result, pending, onImport }: { result: ImportResult; pending: boolean; onImport: () => void }) {
  const ok = result.results.length - result.errors;
  return (
    <section className={cn(cardClass, "gap-3")}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">
          {result.saved ? `Imported ${result.results.length} rows` : `${result.results.length} rows checked`}
        </h2>
        <span className="text-xs text-muted-foreground">
          {ok} ready{result.errors ? ` · ${result.errors} to fix` : ""}
        </span>
      </header>

      {result.saved ? (
        <p className="flex items-center gap-2 rounded-(--radius-inner) bg-success/10 p-3 text-sm"><CheckCircle2 className="size-4 shrink-0 text-success" /> Saved. Payments without members are waiting in To sort.</p>
      ) : result.errors ? (
        <p role="alert" className="flex items-start gap-2 rounded-(--radius-inner) bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Fix the rows marked below in your file, then upload it again. Nothing is imported until every row is ready.
        </p>
      ) : (
        <button type="button" disabled={pending} onClick={onImport} className={primaryButton}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} Import all {result.results.length} rows
        </button>
      )}

      <ul className="flex max-h-[32rem] flex-col gap-px overflow-auto rounded-(--radius-inner) bg-border ring-1 ring-border">
        {result.results.map((r) => (
          <li key={r.line} className={cn("flex items-start gap-3 bg-card px-3.5 py-2.5 text-sm", r.error && "bg-destructive/5")}>
            <span className="w-10 shrink-0 text-xs text-muted-foreground tabular">Row {r.line}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{r.summary}</span>
              {r.error && <span className="block text-xs text-destructive">{r.error}</span>}
            </span>
            {r.error ? <AlertTriangle className="size-4 shrink-0 text-destructive" /> : <CheckCircle2 className="size-4 shrink-0 text-success" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
