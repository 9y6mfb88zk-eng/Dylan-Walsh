import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="mt-8 text-2xl font-semibold">This page does not exist</h1>
      <p className="mt-2 text-sm text-muted">Check the address, or go back to the dashboard.</p>
      <ButtonLink href="/app" variant="primary" className="mt-6">
        Go to dashboard
      </ButtonLink>
    </main>
  );
}
