import { headers } from "next/headers";
import Script from "next/script";
import type { ReactNode } from "react";
import { SiteFooter } from "@/features/marketing/site-footer";
import { SiteNav } from "@/features/marketing/site-nav";
import { analytics, consentState } from "@/server/consent";

/** The public pages. Analytics can only load here, never on pages that need signing in. */
export default async function Layout({ children }: { children: ReactNode }) {
  const [{ choice }, h] = await Promise.all([consentState(), headers()]);
  const a = choice?.analytics ? analytics() : undefined;
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <SiteNav />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      {a ? <Script src={a.src} data-website-id={a.site} data-domain={a.site} nonce={h.get("x-nonce") ?? undefined} strategy="afterInteractive" /> : null}
    </div>
  );
}
