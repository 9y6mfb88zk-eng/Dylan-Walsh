import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";

export interface Audience {
  title: string;
  intro: string;
  button: { href: string; label: string };
  second?: { href: string; label: string };
  points: [string, string][];
  privacy: { title: string; body: string };
}

export function AudiencePage({ page, picture }: { page: Audience; picture: ReactNode }) {
  return (
    <>
      <section className="bg-navy-950">
        <div className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-10 px-5 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:px-8 lg:py-20">
          <div>
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-[-0.025em] text-white! sm:text-5xl">{page.title}</h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-navy-200">{page.intro}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <ButtonLink href={page.button.href} variant="primary" size="lg">
                {page.button.label}
              </ButtonLink>
              {page.second ? (
                <ButtonLink href={page.second.href} variant="outline-light" size="lg">
                  {page.second.label}
                </ButtonLink>
              ) : null}
            </div>
          </div>
          <div>{picture}</div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-16 lg:px-8 lg:py-20">
        <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {page.points.map(([t, d]) => (
            <div key={t} className="border-t border-line-strong pt-4">
              <dt className="text-lg font-semibold text-ink">{t}</dt>
              <dd className="mt-1.5 max-w-prose text-[15px] leading-relaxed">{d}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-14 rounded-xl bg-canvas p-6 sm:p-8">
          <h2 className="text-lg font-semibold">{page.privacy.title}</h2>
          <p className="mt-2 max-w-prose text-[15px] leading-relaxed">{page.privacy.body}</p>
        </div>
      </section>
    </>
  );
}
