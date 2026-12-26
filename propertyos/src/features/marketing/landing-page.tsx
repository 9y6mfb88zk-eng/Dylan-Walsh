import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { StreetScene } from "@/components/brand/property-art";
import { ButtonLink } from "@/components/ui/button";
import { CostsFragment } from "./costs-fragment";
import { DocumentsFragment, QueueFragment, TriageFragment } from "./fragments";
import { Pricing } from "./pricing";
import { ProductPreview } from "./product-preview";
import { SECTIONS } from "./sections";
import { SiteNav } from "./site-nav";
import { TryRepair } from "./try-repair";

const wrap = "mx-auto max-w-6xl px-5 lg:px-8";
const h2 = "text-3xl font-semibold tracking-[-0.02em]";

export function LandingPage() {
  return (
    <div className="bg-surface">
      <SiteNav />
      <main id="main">
        <Hero />
        <Features />
        <Journey />
        <Benefits />
        <Pricing />
        <Faq />
      </main>
      <Closing />
    </div>
  );
}

function Hero() {
  return (
    <section className="relative">
      <div className="absolute inset-x-0 top-0 bottom-28 bg-navy-950 lg:bottom-40" aria-hidden />
      <div className={`${wrap} relative pt-14 lg:pt-20`}>
        <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <h1 className="text-[42px] leading-[1.05] font-semibold tracking-[-0.03em] text-white sm:text-[56px]">
            Property maintenance. <span className="lg:block">Under control.</span>
          </h1>
          <div>
            <p className="max-w-md text-[17px] leading-relaxed text-navy-200">
              Manage properties, coordinate repairs and keep tenants informed with one intelligent property maintenance platform.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/app" variant="primary" size="lg">
                Explore the demo
                <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <ButtonLink href="/tenant" variant="outline-light" size="lg">
                See the tenant view
              </ButtonLink>
            </div>
          </div>
        </div>
        <div className="mt-12 lg:mt-16">
          <ProductPreview />
        </div>
      </div>
    </section>
  );
}

function Feature({ title, body, children, className }: { title: string; body: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col rounded-xl border border-line bg-canvas p-5 sm:p-7 ${className ?? ""}`}>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-md text-[15px] leading-relaxed">{body}</p>
      <div className="mt-6 flex flex-1 flex-col justify-end">{children}</div>
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="py-20 lg:py-24">
      <div className={wrap}>
        <h2 className={`${h2} max-w-xl`}>Everything a repair touches, in one place</h2>
        <p className="mt-3 max-w-xl text-base">The report, the contractor, the quotation, the visit and the invoice all sit on the same case.</p>
        <div className="mt-10 grid gap-4 lg:grid-cols-5">
          <Feature className="lg:col-span-3" title="One list of what needs you" body="Prices to approve, visits to book, invoices to pay. Decide on the spot. Everything else is with someone, and you can see who.">
            <QueueFragment />
          </Feature>
          <Feature className="lg:col-span-2" title="AI maintenance coordinator" body="Reads a tenant's message and suggests an urgency, a trade and the questions to ask. You decide what happens.">
            <TriageFragment />
          </Feature>
          <Feature className="lg:col-span-2" title="Costs by property" body="Know which homes cost the most to run, by month, category or UK tax year.">
            <CostsFragment />
          </Feature>
          <Feature className="lg:col-span-3" title="Certificates by property" body="See which homes have their gas, electrical, energy and insurance records in date, and start a renewal from the same screen.">
            <DocumentsFragment />
          </Feature>
        </div>
        <dl className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-3">
          {[
            ["Contractor directory", "Trades, service areas and past jobs, so you can pick someone who already knows the property."],
            ["Tenant portal", "Tenants report problems from their phone, add photos and follow progress without ringing you."],
            ["Property profiles", "Tenancy details, repair history, spending and documents for each address."],
          ].map(([t, d]) => (
            <div key={t} className="border-t border-line-strong pt-4">
              <dt className="text-[15px] font-semibold text-ink">{t}</dt>
              <dd className="mt-1 text-[15px] leading-relaxed">{d}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Journey() {
  return (
    <section id="how-it-works" className="bg-navy-900 py-20 text-navy-200 lg:py-24">
      <div className={wrap}>
        <h2 className={`${h2} text-white!`}>Try a repair from both sides</h2>
        <p className="mt-3 mb-10 max-w-xl text-base">Report a leak as the tenant, then deal with it as the landlord. It takes six taps.</p>
        <TryRepair />
      </div>
    </section>
  );
}

const BENEFITS = [
  ["Late-night texts", "A tenant messages \u201cthe boiler\u2019s gone\u201d and you spend two days asking questions.", "Reports arrive with the room, the problem, photos and times someone can be home."],
  ["Chasing quotations", "Prices sit in texts, voicemails and three inboxes.", "Each quotation is on its case, next to your estimate, ready to approve or decline."],
  ["Tenants asking for news", "\u201cAny update?\u201d arrives most mornings.", "Tenants can see the stage, the visit time and your messages in their portal."],
  ["Tax return season", "You hunt for a year of invoices in January.", "Costs are already grouped by property and tax year. Export them as a spreadsheet."],
];

function Benefits() {
  return (
    <section className="py-20 lg:py-24">
      <div className={wrap}>
        <h2 className={`${h2} max-w-xl`}>Less chasing for you, fewer surprises for tenants</h2>
        <div className="mt-10">
          <div className="hidden grid-cols-[220px_1fr_1fr] gap-8 pb-3 text-[13px] font-medium text-muted md:grid" aria-hidden>
            <span />
            <span>Juggling it yourself</span>
            <span>With PropertyOS</span>
          </div>
          <dl>
            {BENEFITS.map(([title, before, after]) => (
              <div key={title} className="grid gap-x-8 gap-y-2 border-t border-line-strong py-6 md:grid-cols-[220px_1fr_1fr]">
                <dt className="text-base font-semibold text-ink">{title}</dt>
                <dd className="text-[15px] leading-relaxed text-muted">
                  <span className="sr-only">Juggling it yourself: </span>
                  {before}
                </dd>
                <dd className="text-[15px] leading-relaxed text-ink">
                  <span className="sr-only">With PropertyOS: </span>
                  {after}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

const QUESTIONS = [
  ["Who is PropertyOS for?", "Independent landlords, landlords with several properties, and small to mid-sized property management companies in the UK."],
  ["Is the AI coordinator live?", "Not yet. In this demo, suggestions come from keyword rules that run in your browser, so you can see how the feature will work. No AI service is connected."],
  ["Does it decide which repairs are urgent?", "No. It suggests an urgency and explains why. You confirm or change it. It does not give safety advice, and tenants should always call the emergency services or the gas emergency line when there is a risk to life."],
  ["Do tenants need an app?", "No. The tenant portal opens in a phone's browser. They can report a problem, add photos and follow progress."],
  ["Will it keep me compliant?", "It shows when gas safety records, electrical reports and insurance are due to expire. You remain responsible for meeting your legal duties as a landlord."],
  ["What happens to information I enter in the demo?", "It is kept in your own browser so you can carry on after a refresh, and it is replaced with fresh sample data after two weeks. It is not sent anywhere. You can clear it with \u201cReset demo data\u201d in the account menu."],
];

function Faq() {
  return (
    <section id="faq" className="border-t border-line py-20 lg:py-24">
      <div className={`${wrap} grid gap-x-12 gap-y-8 lg:grid-cols-[320px_minmax(0,1fr)]`}>
        <h2 className={h2}>Questions landlords ask</h2>
        <div className="border-b border-line-strong">
          {QUESTIONS.map(([q, a]) => (
            <details key={q} className="group border-t border-line-strong">
              <summary className="flex list-none items-center justify-between gap-6 py-4.5 text-base font-medium text-ink">
                {q}
                <Plus className="size-4.5 shrink-0 text-muted transition-transform duration-150 group-open:rotate-45" aria-hidden />
              </summary>
              <p className="max-w-[62ch] pb-5 text-[15px] leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <footer className="bg-navy-950 text-navy-200">
      <div className={`${wrap} pt-20 pb-14 lg:pt-24`}>
        <h2 className={`${h2} max-w-lg text-white!`}>See your next repair handled start to finish</h2>
        <p className="mt-3 max-w-lg text-base">The demo is loaded with eight fictional properties. Report a problem as a tenant, then switch sides and deal with it.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <ButtonLink href="/app" variant="light" size="lg">
            Explore the demo
          </ButtonLink>
          <ButtonLink href="/tenant/report" variant="outline-light" size="lg">
            Report a problem as a tenant
          </ButtonLink>
        </div>
      </div>
      <StreetScene className="block h-32 w-full sm:h-40" />
      <div className="border-t border-navy-700 bg-navy-900">
        <div className={`${wrap} flex flex-wrap items-start justify-between gap-x-16 gap-y-8 py-10`}>
          <div>
            <Logo light />
            <p className="mt-3 max-w-xs text-sm">Property maintenance management for UK landlords.</p>
          </div>
          <nav aria-label="Footer" className="flex gap-16 text-sm">
            <ul className="space-y-1">
              {SECTIONS.map((s) => (
                <li key={s.href}>
                  <a href={s.href} className="inline-block py-1 hover:text-white">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <ul className="space-y-1">
              {[
                ["/app", "Landlord demo"],
                ["/app/coordinator", "AI coordinator demo"],
                ["/tenant", "Tenant portal demo"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="inline-block py-1 hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className={`${wrap} pb-8 text-[13px] text-navy-300`}>PropertyOS is a prototype. All people, companies, addresses and figures shown are fictional.</p>
      </div>
    </footer>
  );
}
