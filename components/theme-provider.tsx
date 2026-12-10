"use client";

import { useEffect } from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";

/** Keep these in step with `viewport.themeColor` in app/layout.tsx. */
const THEME_COLOR = { light: "#f2f3f5", dark: "#0a0a0b" } as const;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <ThemeColorSync />
      {children}
    </NextThemesProvider>
  );
}

/**
 * The browser bar colour (`<meta name="theme-color">`) is served per device setting. When the
 * user picks a theme with the toggle, point every theme-color tag at that theme instead, so a
 * phone in dark mode showing Hazina in light mode doesn't get a dark bar over a light page.
 */
function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    document
      .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute("content", THEME_COLOR[resolvedTheme]));
  }, [resolvedTheme]);
  return null;
}
