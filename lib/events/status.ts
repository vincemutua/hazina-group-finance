// An event's status (requirements §6.2): Upcoming · Current · Past · Postponed · Cancelled.
// Only "postponed" and "cancelled" are set by hand; the rest follow from what has happened:
//   upcoming   nothing paid yet and the day is still ahead
//   current    payments have started (collection timing is informal), or the day has come,
//              until the event is closed
//   past       closed: what was left went to the kitty
// Postponed events keep their new date and sit with the upcoming or current ones; cancelled
// ones sit with the past.

export type EventStatus = "upcoming" | "current" | "past" | "postponed" | "cancelled";
export type EventTab = "current" | "upcoming" | "past";

export const STATUS_LABEL: Record<EventStatus, string> = {
  upcoming: "Upcoming",
  current: "Current",
  past: "Past",
  postponed: "Postponed",
  cancelled: "Cancelled",
};

export function eventStatus(
  e: { state: "active" | "postponed" | "cancelled"; closedAt: Date | string | null; eventDate: string },
  paymentsCount: number,
  today: string,
): { status: EventStatus; tab: EventTab } {
  if (e.state === "cancelled") return { status: "cancelled", tab: "past" };
  if (e.closedAt) return { status: "past", tab: "past" };
  const started = paymentsCount > 0 || e.eventDate <= today;
  if (e.state === "postponed") return { status: "postponed", tab: started ? "current" : "upcoming" };
  return started ? { status: "current", tab: "current" } : { status: "upcoming", tab: "upcoming" };
}
