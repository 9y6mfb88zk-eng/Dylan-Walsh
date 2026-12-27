import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/features/marketing/contact-form";
import { env } from "@/server/env";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/contact", "Contact", "Ask a question about PropertyOS, get help with your account or make a request about your personal data.");

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { topic } = await searchParams;
  const email = env().SUPPORT_EMAIL;
  return (
    <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 px-5 py-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:px-8 lg:py-20">
      <div>
        <h1 className="text-4xl font-semibold tracking-[-0.025em]">Contact us</h1>
        <p className="mt-4 max-w-md text-base leading-relaxed">Ask before you sign up, or tell us when something isn&apos;t working.</p>
        {email ? (
          <p className="mt-4 text-base">
            You can also email{" "}
            <a href={`mailto:${email}`} className="text-accent underline underline-offset-2">
              {email}
            </a>
            .
          </p>
        ) : null}
        <h2 className="mt-9 text-base font-semibold">Need a repair?</h2>
        <p className="mt-1 max-w-md text-[15px] leading-relaxed">
          We can&apos;t arrange repairs. <Link href="/sign-in" className="text-accent underline underline-offset-2">Sign in</Link> to report one, or contact your landlord. If you smell gas, call 0800 111 999. If anyone is in danger, call 999.
        </p>
      </div>
      <ContactForm topic={typeof topic === "string" ? topic : undefined} />
    </div>
  );
}
