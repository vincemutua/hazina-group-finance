import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Hazina", template: "%s · Hazina" },
  description: "The youth group treasurer's assistant: the kitty, events, members and reports.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f3f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // next-themes sets the `dark` class on <html> before paint, so React must not warn about it.
    <html lang="en" suppressHydrationWarning className={`${manrope.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ThemeProvider>
          {children}
          {/* Above the bottom tab bar on phones. */}
          <Toaster position="bottom-center" offset={{ bottom: 96 }} mobileOffset={{ bottom: 92 }} />
        </ThemeProvider>
      </body>
    </html>
  );
}
