import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { env } from "@/server/env";
import { CookieSettingsButton } from "@/features/consent/consent";
import { AUDIENCES, SECTIONS } from "./sections";

const COLUMNS = [
  { title: "Product", links: SECTIONS },
  { title: "Who it is for", links: AUDIENCES },
  { title: "Help", links: [{ href: "/contact", label: "Contact" }, { href: "/sign-in", label: "Sign in" }, { href: "/register", label: "Start free trial" }] },
  { title: "Legal", links: [{ href: "/privacy", label: "Privacy" }, { href: "/cookies", label: "Cookies" }, { href: "/terms", label: "Terms" }] },
];

export function SiteFooter() {
  const { COMPANY_NAME, COMPANY_NUMBER, COMPANY_ADDRESS } = env();
  return (
    <footer className="border-t border-navy-700 bg-navy-900 text-navy-200">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-9 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:px-8">
        <div>
          <Logo light />
          <p className="mt-3 max-w-xs text-sm">Property maintenance management for UK landlords.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-7 text-sm sm:grid-cols-4">
          {COLUMNS.map((c) => (
            <div key={c.title}>
              <h2 className="text-[13px] font-medium text-white!">{c.title}</h2>
              <ul className="mt-1.5">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="inline-block py-1.5 hover:text-white">
                      {l.label}
                    </Link>
                  </li>
                ))}
                {c.title === "Legal" ? (
                  <li>
                    <CookieSettingsButton className="py-1.5 hover:text-white" />
                  </li>
                ) : null}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <p className="mx-auto max-w-6xl px-5 pb-8 text-[13px] text-navy-300 lg:px-8">
        {COMPANY_NAME ? `${[COMPANY_NAME, COMPANY_NUMBER && `Company number ${COMPANY_NUMBER}`, COMPANY_ADDRESS].filter(Boolean).join(". ")}. ` : ""}
        The people, companies, addresses and figures in pictures of PropertyOS are made up.
      </p>
    </footer>
  );
}
