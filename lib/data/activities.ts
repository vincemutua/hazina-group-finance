import "server-only";
import { readDb } from "./sql";
import { eatDate } from "./time";
import * as repo from "@/lib/repositories/activities";
import { activityStatus } from "@/lib/services/activities";
import { getMemberOptions } from "./members";

// Read models for the Activities pages. Every figure comes from activityStatus (the service),
// so the list, the detail page, the dashboard and the seed report always agree.

export async function getActivitiesList() {
  const db = await readDb(); // signed-in check + request time
  const now = new Date();
  const list = await repo.allActivities(db);
  // One activity at a time: each status runs 5 queries in parallel, and running every activity
  // at once could exceed the connection limit (see db/client.ts).
  const statuses = [];
  for (const a of list) statuses.push(await activityStatus(db, a.id, now));
  const items = statuses
    .filter((s) => s != null)
    .map((s) => ({
      id: s.activity.id,
      kind: s.activity.kind,
      name: s.activity.name,
      venue: s.activity.venue,
      activityDate: s.activity.activityDate,
      deadline: s.activity.deadline,
      collectionStart: s.activity.collectionStart,
      fee: s.activity.feePerMember,
      phase: s.phase,
      collected: s.collected,
      expected: s.expected,
      spent: s.spent,
      participants: s.participants.filter((p) => p.standing !== "withdrawn").length,
      paid: s.participants.filter((p) => p.standing === "paid" || p.standing === "late").length,
      resultToKitty: s.activity.resultToKitty,
    }));
  return { today: eatDate(now), items };
}

export type ActivityListItem = Awaited<ReturnType<typeof getActivitiesList>>["items"][number];

export async function getActivityDetail(id: number) {
  const db = await readDb();
  const now = new Date();
  const status = await activityStatus(db, id, now);
  if (!status) return null;
  const [services, members, allocations] = await Promise.all([repo.servicesOf(db, id), getMemberOptions(), repo.allocationCount(db, id)]);
  const today = eatDate(now);
  return {
    today,
    status,
    services,
    /** Members not yet on this activity's list, for "Add expected". */
    addable: members.filter((m) => !status.participants.some((p) => p.memberId === m.id)),
    feeLocked: status.activity.collectionStart <= today || allocations > 0,
    hasMoney: allocations > 0,
  };
}

export type ActivityDetail = NonNullable<Awaited<ReturnType<typeof getActivityDetail>>>;
