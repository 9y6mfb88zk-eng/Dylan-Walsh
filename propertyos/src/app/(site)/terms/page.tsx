import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/config/legal";
import { TRIAL_DAYS } from "@/config/plans";
import { Company, LegalPage, Missing } from "@/features/legal/legal-page";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/terms", "Terms of service", "The agreement between you and PropertyOS.");

export default function Page() {
  return (
    <LegalPage title="Terms of service" intro="The agreement between you and us when you use PropertyOS.">
      <section>
        <h2>Who the agreement is with</h2>
        <p>
          These terms are between you and <Company />. By creating an account you agree to them. You need to be 18 or over. If you use PropertyOS for a business, you confirm that you can agree for that business.
        </p>
      </section>
      <section>
        <h2>What PropertyOS does, and what it doesn&apos;t</h2>
        <p>PropertyOS helps landlords keep track of repairs, contractors, invoices and documents, and gives tenants and contractors a place to take part.</p>
        <ul>
          <li>It is not an emergency service. If someone is in danger call 999. If you smell gas call 0800 111 999.</li>
          <li>It does not give legal, safety, tax or building advice. Suggestions about urgency, cause or trade come from fixed rules, can be wrong, and are for you to check.</li>
          <li>Reminders about certificates depend on the dates you enter. You remain responsible for your duties as a landlord, whether or not a reminder arrives.</li>
          <li>It keeps records of invoices. It is not an accounting system, does not check VAT numbers and does not send tax returns.</li>
          <li>We don&apos;t supply, vet or recommend contractors. Any agreement for work is between the landlord and the contractor.</li>
          <li>It does not move money between landlords and contractors.</li>
        </ul>
      </section>
      <section>
        <h2>Your account</h2>
        <p>Keep your password to yourself and tell us if you think someone else has used your account. You are responsible for who you invite and what you let them do. Give accurate information.</p>
      </section>
      <section>
        <h2>Fair use</h2>
        <p>Don&apos;t break the law, upload anything harmful or that you have no right to share, try to reach other people&apos;s records, overload the service or resell it. We may suspend an account that does, and will tell you why unless the law stops us.</p>
      </section>
      <section>
        <h2>Trial, plans and payment</h2>
        <ul>
          <li>Landlords can use everything free for {TRIAL_DAYS} days. We don&apos;t ask for a card.</li>
          <li>After that, making changes needs a paid plan. The prices are on the <Link href="/pricing">pricing page</Link>. VAT is added where it applies.</li>
          <li>Plans renew each month or year until you cancel. Stripe takes the payment and holds your card details.</li>
          <li>You can cancel at any time in your settings. You keep what you have paid for until the end of that month or year.</li>
          <li>If a payment fails, Stripe tries again. If it keeps failing the account becomes read-only. Your records are not deleted because of it.</li>
          <li>We will give you at least 30 days&apos; notice of a price rise.</li>
          <li>Tenants and contractors don&apos;t pay.</li>
        </ul>
        <p><Missing>Refund terms, and the cancellation rights of anyone who is a consumer rather than a business</Missing></p>
      </section>
      <section>
        <h2>Your records</h2>
        <p>What you put into PropertyOS stays yours. You let us store and show it so that we can run the service. You can download it at any time and close your account yourself, which deletes it. Copies in backups are overwritten in time, as the <Link href="/privacy">privacy policy</Link> explains.</p>
      </section>
      <section>
        <h2>Personal data you hold about other people</h2>
        <p>Landlords are responsible for having a lawful reason to hold tenants&apos; and contractors&apos; details. We handle those details only to run the service and only as you instruct us through it. We keep them confidential and secure, use other companies only under written contracts, help you answer requests from the people concerned, tell you without undue delay about a breach, and delete them when you close your account.</p>
        <p><Missing>The full data processing agreement required by Article 28 of the UK GDPR</Missing></p>
      </section>
      <section>
        <h2>If something goes wrong</h2>
        <p>We aim to keep PropertyOS available, but can&apos;t promise it will never be interrupted. Nothing in these terms limits liability that can&apos;t be limited by law, such as for death or injury caused by negligence, or for fraud.</p>
        <p><Missing>Limits on liability, drafted by a solicitor</Missing></p>
      </section>
      <section>
        <h2>Changes, and the law that applies</h2>
        <p>If we change these terms in a way that matters, we will tell account owners at least 30 days before. If you don&apos;t agree you can close your account.</p>
        <p>The law and courts of {LEGAL.law ?? <Missing>jurisdiction</Missing>} apply.</p>
      </section>
    </LegalPage>
  );
}
