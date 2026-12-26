import type { Metadata } from "next";
import { CookieSettingsButton } from "@/features/consent/consent";
import { LegalPage, Table } from "@/features/legal/legal-page";
import { analytics } from "@/server/consent";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/cookies", "Cookie policy", "The cookies PropertyOS uses, what each one does and how to change your choice.");

export default function Page() {
  const a = analytics();
  return (
    <LegalPage title="Cookie policy" intro="Cookies are small files a website keeps on your device. These are all of ours.">
      <section>
        <h2>Essential</h2>
        <p>PropertyOS can&apos;t work without these, so the law doesn&apos;t require us to ask before setting them.</p>
        <Table
          head={["Name", "What it does", "Lasts"]}
          rows={[
            ["propertyos.session_token", "Keeps you signed in", "7 days after you last used PropertyOS"],
            ["propertyos.two_factor", "Remembers that your password was right while you type your code", "10 minutes"],
            ["propertyos.trust_device", "Skips the code on this device, if you asked for that", "30 days"],
            ["pos_home", "Remembers which home you were looking at, if you rent more than one", "6 months"],
            ["pos_consent", "Remembers your answer about cookies", "6 months"],
          ]}
        />
        <p>On a secure connection the first three have __Secure- in front of their name.</p>
      </section>
      <section>
        <h2>Analytics</h2>
        {a ? (
          <p>If you agree, a script from {new URL(a.src).hostname} counts visits to our public pages. It never runs inside your account. Until you agree, nothing is loaded from there.</p>
        ) : (
          <p>We don&apos;t use any analytics at the moment. If that changes we will list it here and ask you first, even if you have already answered.</p>
        )}
      </section>
      <section>
        <h2>Payments</h2>
        <p>When a landlord pays for a plan they are taken to Stripe&apos;s own site, which sets its own cookies. Nothing from Stripe loads on our pages.</p>
      </section>
      <section>
        <h2>Change your mind</h2>
        <p>
          <CookieSettingsButton className="font-medium text-accent underline" />
        </p>
        <p>You can also delete cookies in your browser&apos;s settings. You will be signed out and asked again.</p>
      </section>
    </LegalPage>
  );
}
