import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, ChevronRight, FileText, KeyRound, Scale } from "lucide-react";
import { getReportsIndex } from "@/lib/data/reports";
import { formatMonth } from "@/lib/format";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { PhaseBadge } from "@/components/activities/phase-badge";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader title="Reports" description="Ready for the leaders' meeting: view on screen, or download as PDF or Excel." />
      <Suspense fallback={<PageSkeleton label="Loading reports" rows={5} />}>
        <ReportsLoader />
      </Suspense>
    </div>
  );
}

const linkRow = "flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-accent/60";

async function ReportsLoader() {
  const d = await getReportsIndex();
  return (
    <div className="grid items-start gap-(--space-grid) lg:grid-cols-2">
      <Section icon={FileText} title="Monthly meeting report" description="One-page summary, then every transaction of the month.">
        {d.months.map((m) => (
          <li key={m}>
            <Link href={`/reports/monthly/${m}`} className={linkRow}>
              <span className="flex-1 text-sm font-medium">{formatMonth(m)}</span>
              {m === d.thisMonth && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">So far</span>}
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </Section>
      <div className="flex flex-col gap-(--space-grid)">
        <Section icon={Scale} title="Balance check" description="Compare the real M-PESA balance and cash count with Hazina's.">
          <li>
            <Link href="/reports/balance" className={linkRow}>
              <span className="flex-1 text-sm font-medium">Check the balance</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        </Section>
        <Section icon={KeyRound} title="Handover report" description="Everything a new treasurer needs to take over today.">
          <li>
            <Link href="/reports/handover" className={linkRow}>
              <span className="flex-1 text-sm font-medium">Handover as of today</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        </Section>
        <Section icon={CalendarDays} title="Activity reports" description="Who paid, collected vs expected, budget vs actual.">
          {d.activities.length === 0 && <li className="px-2 py-3 text-sm text-muted-foreground">No activities yet.</li>}
          {d.activities.map((a) => (
            <li key={a.id}>
              <Link href={`/reports/activities/${a.id}`} className={linkRow}>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.name}</span>
                {a.status === "closed" && <PhaseBadge phase="closed" />}
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </Section>
      </div>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
      <header className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </header>
      <ul className="-mx-2 flex flex-col">{children}</ul>
    </section>
  );
}
