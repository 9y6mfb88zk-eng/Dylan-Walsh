# Before real customers

Tick these off in order. "You" means the business running PropertyOS.

## 1. Accounts and services (cost money or need your identity)

- [ ] Choose a host and database, ideally in the UK, and a place for off-site backups
- [ ] Domain, DNS and HTTPS
- [ ] An email service, with SPF, DKIM and DMARC. Send yourself one of each: confirmation, reset, invitation
- [ ] A Stripe account. Test mode first
- [ ] A virus scanner for uploads (`CLAMAV_HOST`), tested with the harmless EICAR file

## 2. Legal (needs a professional)

- [ ] Company details, `src/config/legal.ts` and the `COMPANY_*` settings filled in
- [ ] A solicitor has checked the privacy policy, terms and cookie policy, including: who is controller and processor for tenants' details, the data processing terms landlords need, transfers outside the UK, how long data is kept, consumer cancellation rights for sole landlords, and liability
- [ ] Data processing agreements with each company that handles data for you
- [ ] ICO registration, and a written record of what you process and why
- [ ] A data protection impact assessment considered. Repair reports can reveal health or disability
- [ ] An accountant has checked how you charge VAT, and how invoices look
- [ ] The wording around certificates and urgent repairs checked. Rules differ across England, Wales, Scotland and Northern Ireland
- [ ] Insurance

Then set `LEGAL_REVIEWED=true`.

## 3. Test on the real set-up

- [ ] Backup taken and restored on the real host
- [ ] The daily job runs, and tells you when it fails
- [ ] Uptime and error alerts reach you
- [ ] With Stripe in test mode: subscribe with card `4242 4242 4242 4242`, change plan, fail a payment with `4000 0000 0000 0341`, cancel, and see each one arrive in Settings, Plan and billing
- [ ] The whole repair journey on a real iPhone and Android phone
- [ ] A screen reader through the tenant's report form
- [ ] An independent security test, and its findings fixed
- [ ] A few friendly landlords for some weeks

## 4. Launch

- [ ] Live Stripe keys, prices and webhook, with `STRIPE_ALLOW_LIVE=true`. Make one real payment and refund it
- [ ] `SEARCH_INDEXING=true`
- [ ] Someone reads support messages and `/admin` every working day
