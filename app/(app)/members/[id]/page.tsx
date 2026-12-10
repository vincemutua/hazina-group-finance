import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { getMember } from "@/lib/data/members";
import { formatDay, formatWhen } from "@/lib/format";
import { PURPOSE_LABEL, ROLE_LABEL } from "@/lib/validation/schemas";
import { Avatar, Card, Chip, HeroCard, PageHeader, Skeleton, StatTile } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { EditPerson } from "@/components/members/person-form";

export const metadata: Metadata = { title: "Member" };

export default function MemberPage({ params }: PageProps<"/members/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[28rem]" />}>
      <Member params={params} />
    </Suspense>
  );
}

async function Member({ params }: { params: PageProps<"/members/[id]">["params"] }) {
  const id = Number((await params).id);
  const d = Number.isInteger(id) && id > 0 ? await getMember(id) : null;
  if (!d) notFound();
  const { person: p, totals: t } = d;
  const isMember = p.role === "member";

  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader
        back={{ href: "/members", label: "Members" }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={p.fullName} className="size-11 text-sm" /> {p.fullName}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Chip tone={isMember ? "neutral" : "accent"}>{ROLE_LABEL[p.role]}</Chip>
            {p.memberSince && <span>Member since {formatDay(p.memberSince, { weekday: false })}</span>}
            {p.phoneMasked && <span className="tabular">{p.phoneMasked}</span>}
          </span>
        }
      >
        <EditPerson id={p.id} initial={{ fullName: p.fullName, role: p.role, phoneMasked: p.phoneMasked ?? "" }} />
      </PageHeader>

      <div className="grid gap-(--space-grid) md:grid-cols-[1.3fr_2fr]">
        <HeroCard>
          <p className="text-sm text-hero-silver">{isMember ? "Paid in total" : "Contributed in total"}</p>
          <Money cents={t.all} className="text-4xl" decimalsClassName="text-hero-silver" />
          {isMember && (
            <p className="mt-auto flex items-center gap-1.5 text-sm text-hero-silver">
              {d.registeredThisYear ? (
                <>
                  <BadgeCheck className="size-4 text-hero-accent" /> Registered for {d.year}
                </>
              ) : (
                `Not registered for ${d.year} yet`
              )}
            </p>
          )}
        </HeroCard>
        <div className="grid grid-cols-2 gap-(--space-grid) lg:grid-cols-3">
          {isMember && (
            <StatTile label="Registration">
              <Money cents={t.registration} decimals={false} />
            </StatTile>
          )}
          {isMember && (
            <StatTile label="Events">
              <Money cents={t.event} decimals={false} />
            </StatTile>
          )}
          <StatTile label="Collections">
            <Money cents={t.collection} decimals={false} />
          </StatTile>
          <StatTile label={`Joined in ${d.year}`} note={d.joinedThisYear.length === 0 ? (isMember && d.registeredThisYear ? "Registered, no activities yet" : undefined) : undefined}>
            <span className="font-semibold tabular">{d.joinedThisYear.length}</span>
          </StatTile>
        </div>
      </div>

      <div className="grid gap-(--space-grid) lg:grid-cols-[2fr_1fr]">
        <Card title="History" subtitle="Everything paid, newest first">
          {d.history.length ? (
            <ol className="relative flex flex-col gap-4 border-l-2 border-border pl-5">
              {d.history.map((h, i) => (
                <li key={i} className="relative">
                  <span className="absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full bg-money-in ring-4 ring-card" aria-hidden />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {h.eventId ? (
                          <Link href={`/events/${h.eventId}`} className="hover:text-primary hover:underline">
                            {h.eventName}
                          </Link>
                        ) : (
                          PURPOSE_LABEL[h.purpose]
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatWhen(h.paidAt)}
                        {h.method === "cash" && " · cash"}
                        {h.thirdParty && ` · paid by ${h.payer}`}
                      </p>
                    </div>
                    <Money cents={h.amount} flow="in" decimals={false} className="text-sm" />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing paid yet.</p>
          )}
        </Card>
        <Card title={`Participation ${d.year}`} subtitle="Events and collections joined">
          {d.joinedThisYear.length ? (
            <ul className="flex flex-col divide-y divide-border">
              {d.joinedThisYear.map((e) => (
                <li key={e.id}>
                  <Link href={`/events/${e.id}`} className="flex justify-between gap-3 py-2 text-sm hover:text-primary">
                    <span className="truncate">{e.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDay(e.date, { weekday: false, year: false })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{isMember && d.registeredThisYear ? "Registered, but hasn't joined any activities yet." : "None yet this year."}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
