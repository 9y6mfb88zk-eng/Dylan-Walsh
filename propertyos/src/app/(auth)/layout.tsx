import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { robots: { index: false } };
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="px-5 pt-6 sm:pt-10">
        <Link href="/" aria-label="PropertyOS home" className="mx-auto flex w-fit">
          <Logo />
        </Link>
      </header>
      <main id="main" className="mx-auto w-full max-w-md flex-1 px-4 py-8 sm:py-10">
        {children}
      </main>
      <footer className="flex flex-wrap justify-center gap-x-5 gap-y-1 px-5 pb-8 text-[13px] text-muted">
        <Link href="/privacy" className="hover:underline">
          Privacy
        </Link>
        <Link href="/cookies" className="hover:underline">
          Cookies
        </Link>
        <Link href="/terms" className="hover:underline">
          Terms
        </Link>
        <Link href="/contact" className="hover:underline">
          Contact
        </Link>
      </footer>
    </div>
  );
}
