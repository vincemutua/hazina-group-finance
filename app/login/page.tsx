import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-(--space-page-x) py-12">
      <div className="absolute top-4 right-(--space-page-x)">
        <ThemeToggle />
      </div>

      <main className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-hero text-lg font-bold text-hero-accent ring-1 ring-hero-border">
            H
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Sign in to Hazina</h1>
            <p className="mt-1 text-sm text-muted-foreground">The treasurer&apos;s assistant.</p>
          </div>
        </div>

        <div className="rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
          <SignInForm />
        </div>

        <p className="mt-6 text-center text-xs text-balance text-muted-foreground">
          Forgot your password? Reset it in Supabase under Authentication → Users.
        </p>
      </main>
    </div>
  );
}
