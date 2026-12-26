import "@fontsource-variable/hanken-grotesk";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toasts } from "@/components/ui/toasts";
import { ConsentProvider } from "@/features/consent/consent";
import { ToastProvider } from "@/lib/toasts";
import { consentState } from "@/server/consent";
import { env } from "@/server/env";
import { siteUrl } from "@/server/site";
import "./globals.css";

/** Pages depend on settings and cookies, so none are made at build time. The build needs no configuration or secrets. */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  // Search engines are only let in when that has been switched on, so test copies of the site never appear in results.
  return {
    metadataBase: siteUrl(),
    title: { default: "PropertyOS", template: "%s | PropertyOS" },
    description: "Property maintenance management for UK landlords.",
    applicationName: "PropertyOS",
    formatDetection: { telephone: false },
    ...(env().SEARCH_INDEXING ? {} : { robots: { index: false, follow: false } }),
  };
}

export const viewport: Viewport = { themeColor: "#0a1322" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" data-scroll-behavior="smooth">
      <body>
        <ConsentProvider {...await consentState()}>
          <ToastProvider>
            {children}
            <Toasts />
          </ToastProvider>
        </ConsentProvider>
      </body>
    </html>
  );
}
