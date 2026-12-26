import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="mt-8 text-2xl font-semibold">This page does not exist</h1>
      <p className="mt-2 text-sm text-muted">The address may be mistyped, or the page may have been removed.</p>
      <ButtonLink href="/go" variant="primary" className="mt-6">
        Go to PropertyOS
      </ButtonLink>
    </main>
  );
}
