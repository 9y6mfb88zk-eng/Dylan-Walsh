# PropertyOS

Property maintenance management for UK landlords, their tenants and their contractors: repairs, quotations, visits, invoices, certificates and costs, each landlord's records kept apart from everyone else's.

It is a Next.js app on Postgres. Nothing it needs has to be paid for to run or test it.

**Status: beta. Not yet ready for public launch.** What is left, and who has to do it, is in [docs/LAUNCH.md](docs/LAUNCH.md).

This folder is separate from the JARVIS project in the same repository. It has its own packages, checks and deployment.

## Run it on your computer

You need Node.js 22 or newer and Postgres 16 or newer.

```bash
cd propertyos
npm install
cp .env.example .env       # fill in the "Needed" section
npm run db:migrate
npm run dev                # http://localhost:3000
```

In development, emails that can't be sent because no email service is set up are printed in the terminal, so you can still follow the links.

To look around with data in place, register, open an account and choose **Add sample data**. It is fictional, clearly marked and removed in one click.

## Checks

| Command | What it does |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Types and code rules |
| `npm test` | Rules, sums, permissions and account isolation, against a real database |
| `npm run build` then `npm run test:e2e` | Whole journeys in a real browser, at three screen widths, with accessibility rules |
| `npm audit` | Known problems in packages |

The tests wipe the databases they use. They refuse to run unless the database name ends in `_test` or `_e2e`. Set `TEST_DATABASE_URL` and `E2E_DATABASE_URL`, and run `npm run db:migrate` against each first. The browser tests use a stand-in for Stripe and a local mail catcher: nothing leaves your computer.

## Where things are

```
src/app            Pages and routes
src/features       One folder per area of the product
src/components     Shared interface pieces
src/lib            Shared rules: workflow, calculations, certificates, triage
src/config         Plans and prices, legal facts
src/server         Everything that touches the database, files, email or Stripe
  mutate.ts        The one way in for changes: checks sign-in, role, account and input, then runs an action
  actions/         What landlords, tenants and contractors can do
  db.ts            Database access, limited to one account by row-level security
  jobs.ts          Daily reminders and data retention
drizzle            Database migrations
deploy             Docker Compose and Caddy, for a single server
scripts            Migrations, daily job, administrator access, backup, restore
```

## Documents

- [Configuration](docs/CONFIGURATION.md): every setting, and what stops working without it
- [Deployment](docs/DEPLOYMENT.md): installing, updating, rolling back, backups, restoring, monitoring
- [Security](docs/SECURITY.md): how it is protected, what has been checked, what has not
- [Launch checklist](docs/LAUNCH.md): what is left before real customers

## Worth knowing

- **AI coordinator and property intelligence** follow fixed rules written in this code. No AI service is used and nothing is sent to one. Suggestions are for a person to check and are not professional advice.
- **PropertyOS doesn't move money** between landlords and contractors. It records invoices and payments made elsewhere. It isn't an accounting or tax compliance system.
- Landlords receive and approve contractors' invoices. Raising invoices to tenants, such as for rent, is not included.
