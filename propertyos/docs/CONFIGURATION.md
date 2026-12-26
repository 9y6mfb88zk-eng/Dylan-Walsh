# Configuration

All settings are environment variables, read by the server only. None reach the browser. Locally they come from `.env`, which is never committed. In production, set them in your host's secret settings.

## Needed

| Setting | What it is |
| --- | --- |
| `DATABASE_URL` | Postgres 16 or newer. Add `?sslmode=verify-full` when the database is reached over a network. The login needs permission to create a role the first time migrations run (`CREATEROLE`) |
| `BETTER_AUTH_SECRET` | At least 32 random characters: `openssl rand -base64 32`. Changing it signs everyone out and makes existing two-step sign-in set-ups unusable, so keep it safe |
| `APP_URL` | The full address, with `https://` in production. The app refuses to start sign-in on plain `http` other than on localhost |
| `CRON_SECRET` | Shared with whatever calls the daily job. Without it there are no reminders and no data retention |

## Email

| Setting | What it is |
| --- | --- |
| `SMTP_URL` | Any SMTP service, such as `smtps://user:password@smtp.example.com:465` |
| `EMAIL_FROM` | `PropertyOS <no-reply@your-domain>`. Set up SPF, DKIM and DMARC for the domain first, or messages will go to spam |
| `SUPPORT_EMAIL` | Shown on the site, and told about contact messages |

**Without email in production, nobody can register or reset a password**, because both need a link. The form says so rather than pretending. Other messages are stored as not sent and listed in the admin area, where they can be sent later. The app never reports an email as sent unless the mail server accepted it.

## Files

| Setting | What it is |
| --- | --- |
| `STORAGE_DRIVER` | `disk` (default), `s3`, or `database`, which keeps files in Postgres. Use `database` only for small set-ups on hosts without a permanent disk: files count towards the database's size limit |
| `STORAGE_DIR` | Folder for `disk`. It must be on permanent storage and in your backups |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Any S3-compatible service. Keep the bucket private: files are always served through the app, which checks who is asking |
| `CLAMAV_HOST`, `CLAMAV_PORT` | A ClamAV server for virus scanning. Without it, uploads are still checked by content, but not scanned |

## Stripe

| Setting | What it is |
| --- | --- |
| `STRIPE_SECRET_KEY` | Use an `sk_test_` key. Live keys are refused unless `STRIPE_ALLOW_LIVE=true` |
| `STRIPE_WEBHOOK_SECRET` | From the webhook you create for `APP_URL/api/stripe/webhook` |
| `STRIPE_PRICE_<PLAN>_<MONTH or YEAR>` | Price ids, for `STARTER`, `PORTFOLIO` and `PROFESSIONAL` |
| `STRIPE_AUTOMATIC_TAX` | `true` once you are VAT registered and Stripe Tax is set up |

To set up test mode:

1. In Stripe's test mode, create three products with monthly and yearly GBP prices that match `src/config/plans.ts`, and copy the price ids.
2. Add a webhook to `APP_URL/api/stripe/webhook` for `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `invoice.finalized`, `invoice.voided` and `invoice.marked_uncollectible`.
3. In the customer portal settings, allow changing plan between those prices, cancelling at the end of the period and updating cards.
4. Go through [the test-mode steps in the launch checklist](LAUNCH.md).

Without Stripe, trials don't end and the billing page says that payments are not set up.

## Who you are

`COMPANY_NAME`, `COMPANY_NUMBER`, `COMPANY_ADDRESS` and `ICO_NUMBER` fill in the legal pages. Anything missing is shown there as "to be added". The companies that handle data for you, backup period and governing law are in `src/config/legal.ts`.

`LEGAL_REVIEWED=true` removes the draft notice from the legal pages. Set it only after a solicitor has checked them.

## Other

| Setting | What it is |
| --- | --- |
| `SEARCH_INDEXING` | `true` lets search engines list the public pages. Off by default, so test copies stay out of results |
| `CLIENT_IP_HEADER` | The header holding the visitor's address, for rate limits. Default `x-forwarded-for`. **Use one your proxy overwrites.** If visitors can set it themselves, they can avoid the per-address limits. The limit on wrong passwords per account works either way |
| `ANALYTICS_SCRIPT_URL`, `ANALYTICS_SITE_ID` | Optional analytics. It loads only on public pages and only after someone accepts. The banner asks everyone again when this changes |
| `AUDIT_RETENTION_MONTHS` | How long the activity log is kept. Default 24 |
| `DATABASE_POOL` | Connections per server. Default 10 |
| `MIGRATION_DATABASE_URL` | A different login for migrations, if your host separates them |

Plans, prices and limits are in `src/config/plans.ts`. Stripe charges what its own prices say, so change both together.
