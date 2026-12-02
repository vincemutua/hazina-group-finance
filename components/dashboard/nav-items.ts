import {
  CalendarDays,
  FileText,
  HandCoins,
  House,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const navItems: NavItem[] = [
  { href: "/", label: "Home", icon: House },
  { href: "/sales", label: "Sales", icon: ShoppingBag },
  { href: "/collections", label: "Collections", icon: HandCoins },
  { href: "/members", label: "Members", icon: Users },
  { href: "/activities", label: "Activities", icon: CalendarDays },
  { href: "/reports", label: "Reports", icon: FileText },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
