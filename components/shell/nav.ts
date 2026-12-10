import { CalendarDays, FileText, House, Plus, Users, Wallet, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Requirements §9: Home · Kitty · + Record · Events · Members, with Reports reached from Home. */
export const HOME: NavItem = { href: "/", label: "Home", icon: House };
export const KITTY: NavItem = { href: "/kitty", label: "Kitty", icon: Wallet };
export const RECORD: NavItem = { href: "/record", label: "Record", icon: Plus };
export const EVENTS: NavItem = { href: "/events", label: "Events", icon: CalendarDays };
export const MEMBERS: NavItem = { href: "/members", label: "Members", icon: Users };
export const REPORTS: NavItem = { href: "/reports", label: "Reports", icon: FileText };

/** Laptop: top pill navigation (Reports included); + Record is its own button. */
export const TOP_NAV = [HOME, KITTY, EVENTS, MEMBERS, REPORTS];
/** Phone: bottom tab bar with + Record in the middle. */
export const TAB_NAV = [HOME, KITTY, RECORD, EVENTS, MEMBERS];

/** `pathname` is null while it isn't known yet (the Suspense fallback): nothing is highlighted. */
export function isActive(pathname: string | null, href: string) {
  if (pathname == null) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
