import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, Plus, Search } from "lucide-react";
import { listMembers } from "@/lib/data/members";
import { formatDay, formatKsh } from "@/lib/format";
import { ROLE_LABEL, ROLES, type Role } from "@/lib/validation/schemas";
import { Avatar, buttonPrimary, Card, Chip, EmptyState, HeroCard, PageHeader, RoundLink, Skeleton } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { inputClass } from "@/components/forms/controls";
import { RegistrationSetup } from "@/components/members/registration-setup";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage({ searchParams }: PageProps<"/members">) {
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title="Members" description="Members, patrons and matrons, built from registration.">
        <Link href="/members/new" className={buttonPrimary}>
          <Plus className="size-4" /> Add person
        </Link>
      </PageHeader>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Members searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Members({ searchParams }: { searchParams: PageProps<"/members">["searchParams"] }) {
  const params = await searchParams;
  const q = one(params.q).slice(0, 80);
  const role = (ROLES as readonly string[]).includes(one(params.role)) ? (one(params.role) as Role) : "";
  const { rows, counts, year, registration: reg } = await listMembers({ q, role });
  const link = (r: Role | "") => {
    const s = new URLSearchParams();
    if (q) s.set("q", q);
    if (r) s.set("role", r);
    const str = s.toString();
    return str ? `/members?${str}` : "/members";
  };

  return (
    <>
      <div className="grid gap-(--space-grid) md:grid-cols-[1.3fr_2fr]">
        <HeroCard>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-hero-silver">Registration {year}</p>
              {reg ? (
                <p className="mt-0.5 text-xs text-hero-silver tabular">{formatKsh(reg.amountPerPerson, { decimals: false })} per member · starts the kitty</p>
              ) : null}
            </div>
            {reg && <RoundLink href={`/events/${reg.id}`} label={`Registration ${year}: who has registered`} className="bg-hero-foreground/10 ring-hero-foreground/15" />}
          </div>
          {reg ? (
            <>
              <Money cents={reg.totals.collected} className="text-4xl" decimalsClassName="text-hero-silver" />
              <p className="text-sm text-hero-silver tabular">
                {reg.totals.paidCount} of {counts.member} members registered
              </p>
            </>
          ) : (
            <div className="flex flex-col gap-3 text-sm text-hero-silver [&_input]:bg-hero-foreground/8 [&_input]:text-hero-foreground [&_label]:text-hero-foreground">
              <p>Registration for {year} isn&apos;t set up yet. It&apos;s the first collection of the year: one fixed fee for every member.</p>
              <RegistrationSetup year={Number(year)} />
            </div>
          )}
        </HeroCard>

        <Card>
          <form action="/members" className="relative" role="search">
            {role && <input type="hidden" name="role" value={role} />}
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input name="q" defaultValue={q} placeholder="Search by name" aria-label="Search members" className={cn(inputClass, "pl-10")} />
          </form>
          <nav aria-label="Filter by role" className="flex flex-wrap gap-2">
            {([["", "All", counts.all], ...ROLES.map((r) => [r, `${ROLE_LABEL[r]}s`, counts[r]])] as [Role | "", string, number][]).map(([r, label, n]) => (
              <Link
                key={r || "all"}
                href={link(r)}
                aria-current={role === r ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors",
                  role === r ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:bg-accent",
                )}
              >
                {label} <span className="text-xs opacity-75 tabular">{n}</span>
              </Link>
            ))}
          </nav>
        </Card>
      </div>

      {rows.length ? (
        <Card title={`${rows.length} ${rows.length === 1 ? "person" : "people"}`}>
          <ul className="grid gap-x-8 md:grid-cols-2">
            {rows.map((m) => (
              <li key={m.id} className="border-b border-border last:border-0 md:[&:nth-last-child(2):nth-child(odd)]:border-0">
                <Link href={`/members/${m.id}`} className="-mx-2 flex items-center gap-3 rounded-(--radius-inner) px-2 py-2.5 hover:bg-accent">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                      {m.name}
                      {m.registered && <BadgeCheck className="size-4 shrink-0 text-money-in" aria-label={`Registered ${year}`} />}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.role !== "member" ? ROLE_LABEL[m.role] : m.memberSince ? `Member since ${formatDay(m.memberSince, { weekday: false })}` : "Member"}
                      {m.role === "member" && !m.registered && " · not registered this year"}
                      {m.joined > 0 && ` · ${m.joined} this year`}
                    </p>
                  </div>
                  {m.role !== "member" && <Chip tone="accent">{ROLE_LABEL[m.role]}</Chip>}
                  <span className="text-sm text-muted-foreground tabular">{formatKsh(m.total, { decimals: false })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState>{q ? `Nobody matches "${q}".` : "Nobody here yet. People are added when they pay, or with Add person."}</EmptyState>
      )}
    </>
  );
}
