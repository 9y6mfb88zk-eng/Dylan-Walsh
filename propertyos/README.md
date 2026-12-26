# PropertyOS: phase 1 prototype

Property maintenance management for UK landlords. This phase is a frontend prototype: a marketing site, a landlord app and a tenant portal, all running on fictional data in the browser. There is no backend, sign-in, payment or live AI, and no API keys are needed.

## Run it

You need Node.js 20.9 or newer.

```bash
cd propertyos
npm install
npm run dev
```

Open http://localhost:3000. For a faster, production-style run use `npm run build` and then `npm start`.

Checks: `npm run typecheck` and `npm run lint`.

## Pages

| Address | What it is |
| --- | --- |
| `/` | Marketing site |
| `/app` | Dashboard, led by a list of decisions to make |
| `/app/properties`, `/app/properties/[id]` | Portfolio, and a profile per property with overview, maintenance, costs, visits, documents and intelligence tabs |
| `/app/maintenance`, `/app/maintenance/[id]` | Case list, board and case view |
| `/app/coordinator` | Simulated AI coordinator |
| `/app/intelligence` | Simulated property intelligence: patterns across cases, visits and invoices |
| `/app/contractors` | Contractor directory |
| `/app/finance` | Trends, comparisons, repeat repairs and invoices by payment stage |
| `/app/documents` | Certificates by property, all files and demo upload |
| `/tenant`, `/tenant/report`, `/tenant/reports/[id]` | Tenant portal |

## How the code is organised

```
src/app          Routes. Thin files that set a title and render a feature.
src/features     One folder per area of the product.
src/components   Shared interface pieces: ui, charts, shell, brand.
src/lib          Data model, sample data, store, calculations, triage rules.
```

The files in `src/lib` that hold the rules:

- `workflow.ts`: every step a case can take. The sample data and the store both use it, so status, quotations, visits, invoices and case history stay in step.
- `selectors.ts`: every figure shown in the product. Spend is the total of invoices, counted on the day each one arrives. Approved quotations with no invoice are shown separately and never counted as spend.
- `tasks.ts`: sorts all open work into "needs you" and "waiting". Every open case is in exactly one list.
- `certificates.ts`: which records each property holds and whether they are in date.
- `contractors.ts`: how contractors are ranked for a job.
- `ask.ts`: answers typed questions in search by matching keywords and adding up records.
- `persist.ts`: saves the demo to local storage and keeps open windows in step.
- `intelligence.ts`: the five pattern checks, as fixed rules with thresholds.
- `triage.ts`: the keyword rules behind the AI coordinator.

Design tokens (colours, radii, shadows) are in `src/app/globals.css`.

## Adding a backend later

- `src/lib/types.ts` is the data model. An API should return these shapes.
- Every change goes through `actions` in `src/lib/store.ts`. Replace those functions with API calls one at a time.
- `analyseReport` in `src/lib/triage.ts` is a keyword matcher. Swap it for a server call that returns the same `TriageResult`.
- `findings` in `src/lib/intelligence.ts` can be replaced the same way.
- `src/lib/seed.ts` and `src/lib/seed-history.ts` hold the sample data. Dates are relative to the day you open the app.

## Known limits

- Changes are kept in one browser's local storage, not on a server. After 14 days the sample data starts again, because its dates are relative to the day it was made. Files opened from disk keep their record after a refresh, but not the file.
- The AI coordinator uses keyword rules, so unusual wording can be categorised wrongly.
- Property intelligence points out patterns in the records. It does not diagnose a building.
- Property pictures are illustrations, not photographs.
- The tenant picker stands in for sign-in.
