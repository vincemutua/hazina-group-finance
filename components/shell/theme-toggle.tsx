"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

/**
 * Light / dark switch. Where the browser supports the View Transitions API, the new theme is
 * revealed in a circle growing from the toggle (requirements §10.3); otherwise, and for people
 * who asked for reduced motion, it simply switches. Icons swap with CSS, so the server and the
 * client render the same markup.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) {
      setTheme(next);
      return;
    }
    const { clientX: x, clientY: y } = e;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => {
      // Switch the class now, inside the transition; next-themes then stores the choice.
      document.documentElement.classList.toggle("dark", next === "dark");
      setTheme(next);
    });
    transition.ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 480, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("grid size-10 place-items-center rounded-full bg-card ring-1 ring-border transition-colors hover:bg-accent", className)}
      aria-label="Switch light or dark mode"
      title="Switch light or dark mode"
    >
      <Sun className="size-4.5 dark:hidden" />
      <Moon className="hidden size-4.5 dark:block" />
    </button>
  );
}
