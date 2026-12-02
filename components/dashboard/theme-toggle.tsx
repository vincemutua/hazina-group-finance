"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

/**
 * Switches between light and dark. Until the user picks one, the device setting applies.
 * Icons swap with CSS (the `dark` class), so the server and client render the same markup.
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="grid size-10 place-items-center rounded-full bg-card ring-1 ring-border transition-colors hover:bg-accent"
      aria-label="Toggle light or dark mode"
      title="Toggle light or dark mode"
    >
      <Sun className="size-[18px] dark:hidden" />
      <Moon className="hidden size-[18px] dark:block" />
    </button>
  );
}
