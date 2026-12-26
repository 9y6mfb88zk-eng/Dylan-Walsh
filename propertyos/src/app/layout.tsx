import "@fontsource-variable/hanken-grotesk";
import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Toasts } from "@/components/ui/toasts";
import { DemoProvider } from "@/lib/demo-context";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PropertyOS: property maintenance, under control", template: "%s | PropertyOS" },
  description: "Manage properties, coordinate repairs and keep tenants informed with one property maintenance platform for UK landlords.",
};

export const viewport: Viewport = { themeColor: "#0a1322" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Demo dates are relative to today, so render at request time rather than at build.
  await connection();
  const now = new Date().toISOString();
  return (
    <html lang="en-GB" data-scroll-behavior="smooth">
      <body>
        <DemoProvider now={now}>
          {children}
          <Toasts />
        </DemoProvider>
      </body>
    </html>
  );
}
