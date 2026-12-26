# API

Every route the server answers, generated from the code on 26 December 2026. All answers are JSON unless noted.

- **Sign-in:** a session cookie (browser) or `Authorization: Bearer <token>` (Windows app). Only `/api/health/ping`, `/api/session`, setup, login, pairing-code redemption, account recovery, bank/calendar callbacks and published studio pages work without one.
- **Changes** (anything but GET) need the header `x-jarvis: 1`, which other websites cannot send.
- **Limits:** 600 requests a minute per device, lower on expensive routes. Over the limit: `429` with `retry-after`.
- **Errors:** `{ "error": "message", "code": "optional" }`.
- **Money** is in whole pence; AI cost is stored in millionths of a dollar.
- **Live updates:** WebSocket at `/ws`, same session. It carries change notices; data is then fetched from the routes below.
- **CRUD** means GET (list), POST, PATCH `/:id` and DELETE `/:id`.

## Sign-in, devices and account

`server/routes/auth.js`

| Route | Methods |
|---|---|
| `/api/session` | GET |
| `/api/setup` | POST |
| `/api/login` | POST |
| `/api/pair/redeem` | POST |
| `/api/recover` | POST |
| `/api/logout` | POST |
| `/api/pair/create` | POST |
| `/api/devices` | GET |
| `/api/devices/:id` | PATCH, DELETE |
| `/api/password` | POST |
| `/api/recovery-codes` | GET, POST |
| `/api/account/delete` | POST |
| `/api/audit` | GET |

## Conversation, tasks, projects, memory, settings

`server/routes/core.js`

| Route | Methods |
|---|---|
| `/api/chat` | POST |
| `/api/conversations` | GET, POST |
| `/api/conversations/:cid/messages` | GET |
| `/api/conversations/:cid/current` | POST |
| `/api/conversations/:cid` | PATCH, DELETE |
| `/api/briefing` | GET |
| `/api/briefing/latest` | GET |
| `/api/tts` | POST |
| `/api/transcribe` | POST |
| `/api/weather` | GET |
| `/api/geocode` | GET |
| `/api/settings` | GET, PATCH |
| `/api/tasks` | GET, POST |
| `/api/tasks/:id` | PATCH, DELETE |
| `/api/reminders` | GET, POST |
| `/api/reminders/:id` | DELETE |
| `/api/projects` | GET, POST |
| `/api/projects/:id` | GET, PATCH, DELETE |
| `/api/projects/:id/report` | GET |
| `/api/projects/:id/milestones` | POST |
| `/api/milestones/:id` | PATCH |
| `/api/memories` | GET, POST, DELETE |
| `/api/memories/profile` | GET |
| `/api/memories/recent` | GET |
| `/api/memories/search` | GET |
| `/api/memories/:id` | PATCH, DELETE |
| `/api/memories/:id/approve` | POST |
| `/api/memories/export` | GET |
| `/api/ideas` | GET |
| `/api/ideas/generate` | POST |
| `/api/ideas/:id/task` | POST |
| `/api/ideas/:id` | DELETE |
| `/api/research` | GET, POST |
| `/api/research/:id` | DELETE |
| `/api/pending` | GET |
| `/api/pending/:pid` | POST |
| `/api/computer` | GET, POST |
| `/api/push/subscribe` | POST |
| `/api/push/unsubscribe` | POST |
| `/api/push/test` | POST |
| `/api/health` | GET |
| `/api/jobs/:job` | POST |

## Alarms, notes, documents, business, automations, diagnostics

`server/routes/upgrade.js`

| Route | Methods |
|---|---|
| `/api/chat/interrupted` | POST |
| `/api/chat/stream` | POST |
| `/api/home` | GET |
| `/api/search` | GET |
| `/api/alarms` | GET, POST |
| `/api/alarms/schedule` | GET |
| `/api/alarms/history` | GET |
| `/api/alarms/sounds` | GET, POST |
| `/api/alarms/sounds/:id/file` | GET |
| `/api/alarms/sounds/:id` | DELETE |
| `/api/alarms/:id` | PATCH, DELETE |
| `/api/alarms/:id/snooze` | POST |
| `/api/alarms/:id/dismiss` | POST |
| `/api/alarms/:id/rang` | POST |
| `/api/alarms/:id/event` | POST |
| `/api/alarms/test` | POST |
| `/api/notifications` | GET |
| `/api/notifications/history` | GET |
| `/api/notifications/read-all` | POST |
| `/api/notifications/dismiss-all` | POST |
| `/api/notifications/:id/read` | POST |
| `/api/notifications/:id/dismiss` | POST |
| `/api/notifications/:id/snooze` | POST |
| `/api/activity` | GET |
| `/api/tasks/categories` | GET |
| `/api/reminders/:id` | PATCH |
| `/api/reminders/:id/snooze` | POST |
| `/api/calendar/search` | GET |
| `/api/notes/search` | GET |
| `/api/notes` | CRUD |
| `/api/sources` | CRUD |
| `/api/documents` | GET, POST |
| `/api/documents/:id` | GET, DELETE |
| `/api/documents/:id/file` | GET |
| `/api/documents/:id/analyze` | POST |
| `/api/research/:id` | PATCH |
| `/api/research/compare` | POST |
| `/api/finance/report` | GET |
| `/api/finance/manual` | GET, POST |
| `/api/finance/manual/:id` | DELETE |
| `/api/finance/reconcile` | POST |
| `/api/savings-goals/:id/contribute` | POST |
| `/api/savings-goals` | CRUD |
| `/api/debts` | CRUD |
| `/api/business/summary` | GET |
| `/api/clients/:id/interactions` | GET |
| `/api/businesses` | CRUD |
| `/api/clients` | CRUD |
| `/api/proposals` | CRUD |
| `/api/invoices` | CRUD |
| `/api/expenses` | CRUD |
| `/api/interactions` | CRUD |
| `/api/proposals/:id/draft` | POST |
| `/api/locations` | CRUD |
| `/api/world` | GET |
| `/api/locations/lookup` | POST |
| `/api/routines` | GET, POST |
| `/api/routines/:id/runs` | GET |
| `/api/routines/:id/run` | POST |
| `/api/macros/match` | POST |
| `/api/history` | GET |
| `/api/history/:kind` | DELETE |
| `/api/activity/command` | POST |
| `/api/routines/:id` | PATCH, DELETE |
| `/api/briefings` | GET |
| `/api/briefings/:id` | GET |
| `/api/briefings/:kind` | POST |
| `/api/focus` | GET |
| `/api/focus/start` | POST |
| `/api/focus/stop` | POST |
| `/api/goals` | CRUD |
| `/api/goal-milestones` | CRUD |
| `/api/habits/:id/check` | POST |
| `/api/habits` | CRUD |
| `/api/smarthome` | GET |
| `/api/smarthome/discover` | POST |
| `/api/smarthome/:entity` | PATCH |
| `/api/smarthome/:entity/control` | POST |
| `/api/diagnostics` | GET |
| `/api/diagnostics/history` | GET |
| `/api/diagnostics/logs` | GET |
| `/api/diagnostics/ai` | GET |
| `/api/diagnostics/test/:check` | POST |
| `/api/boot` | GET |
| `/api/boot/check/:name` | GET |
| `/api/diagnostics/run` | POST |
| `/api/diagnostics/runs` | GET |
| `/api/performance` | GET |
| `/api/awareness` | GET |
| `/api/diagnostics/report` | POST |
| `/api/export` | GET |
| `/api/data/wipe` | POST |

## Bank and finance (read-only)

`server/routes/finance.js`

| Route | Methods |
|---|---|
| `/api/finance` | GET |
| `/api/finance/position` | GET |
| `/api/finance/transactions` | GET |
| `/api/finance/monzo/connect` | POST |
| `/api/finance/sync` | POST |
| `/api/finance/disconnect` | POST |
| `/api/finance/demo` | POST |
| `/api/finance/accounts/:id` | PATCH |
| `/api/finance/transactions/:id` | PATCH |
| `/api/finance/bills` | POST |
| `/api/finance/bills/:id` | PUT, DELETE |
| `/api/finance/budgets/:category` | PUT |

## Calendar

`server/routes/calendar.js`

| Route | Methods |
|---|---|
| `/api/calendar` | GET, POST |
| `/api/calendar/conflicts` | GET |
| `/api/calendar/:id` | PATCH, DELETE |
| `/api/calendar/google/connect` | POST |
| `/api/calendar/google/sync` | POST |
| `/api/calendar/google/disconnect` | POST |

## Flights, world events, map tiles

`server/routes/globalops.js`

| Route | Methods |
|---|---|
| `/api/flights` | GET |
| `/api/flights/status` | GET |
| `/api/flights/search` | GET |
| `/api/flights/aircraft/:hex` | GET |
| `/api/events` | GET |
| `/api/events/refresh` | POST |
| `/api/globalops/status` | GET |
| `/api/globalops/keys` | PATCH |
| `/api/globalops/countries` | GET |
| `/tiles/:layer/:z/:x/:y` | GET |

## Blackbox, Wayfinder, Sentinel, Orbit

`server/routes/ops.js`

| Route | Methods |
|---|---|
| `/api/ops/records` | GET, POST |
| `/api/ops/records/:id` | GET, PATCH, DELETE |
| `/api/ops/meta` | GET |
| `/api/blackbox/dossiers` | POST |
| `/api/blackbox/dossiers/:id/rerun` | POST |
| `/api/wayfinder/destination` | GET |
| `/api/wayfinder/airports` | GET |
| `/api/wayfinder/route` | POST |
| `/api/wayfinder/flight` | GET |
| `/api/wayfinder/plan` | POST |
| `/api/wayfinder/advice` | GET |
| `/api/wayfinder/:id/checkins` | POST |
| `/api/sentinel/check` | POST |
| `/api/sentinel/webcams` | GET |
| `/api/sentinel/webcams/verify` | POST |
| `/api/orbit/group/:g` | GET |
| `/api/orbit/search` | GET |
| `/api/orbit/iss` | GET |
| `/api/orbit/spaceweather` | GET |
| `/api/orbit/launches` | GET |
| `/api/report/situation` | POST |

## Local AI, provider choice and permission to spend

`server/routes/ai.js`

| Route | Methods | Notes |
|---|---|---|
| `/api/ai` | GET | Provider, local model, hardware check, speed tests, where each feature runs |
| `/api/ai/settings` | PATCH | Provider (`local`, `claude`, `hybrid`), model, amount below which SABLE needn't ask, paid voice |
| `/api/ai/start` | POST | Starts Ollama if it is installed but not running |
| `/api/ai/hardware` | POST | Looks at this computer and recommends a model |
| `/api/ai/models` | POST | Downloads one of the listed models |
| `/api/ai/models/stop` | POST | Stops the download |
| `/api/ai/models/:name` | DELETE | Removes a listed model |
| `/api/ai/test` | POST | Runs the speed test |
| `/api/ai/permits/:id` | POST | `{decision: "approve" or "decline"}` for one paid request |

A request that would cost money answers `402` with `code: "paid_permission"` and `request: {id, what, reason, estimatePence, maxPence, text}`.
Nothing has been sent at that point. Approve it at `/api/ai/permits/:id`, then send the same request again with the header
`x-sable-permit: <id>`. An approval covers that one request from that one device, for 15 minutes, up to the stated amount.
Requests over a budget answer `402` with `code: "spending_limit"`, whether or not they were approved.

## Agents, approvals, opportunities, revenue, studio, market, trading lab

`server/routes/sable.js`

| Route | Methods |
|---|---|
| `/site/:slug/{*path}` | GET |
| `/preview/:token/{*path}` | GET |
| `/api/sable/status` | GET |
| `/api/sable/overview` | GET |
| `/api/sable/settings` | PATCH |
| `/api/sable/usage` | GET |
| `/api/agents` | GET |
| `/api/runs` | GET, POST |
| `/api/runs/:id` | GET, DELETE |
| `/api/runs/:id/pause` | POST |
| `/api/runs/:id/cancel` | POST |
| `/api/runs/:id/resume` | POST |
| `/api/runs/:id/answer` | POST |
| `/api/agents/stop` | POST |
| `/api/agents/release` | POST |
| `/api/agents/limits` | PATCH |
| `/api/agents/away` | GET |
| `/api/agents/away/seen` | POST |
| `/api/approvals` | GET |
| `/api/approvals/:id` | GET, POST |
| `/api/opportunities/meta` | GET |
| `/api/opportunities` | GET, POST |
| `/api/opportunities/:id` | GET, PATCH, DELETE |
| `/api/opportunities/:id/validation` | POST |
| `/api/opportunities/validation/:vid` | DELETE |
| `/api/opportunities/:id/convert` | POST |
| `/api/revenue` | GET |
| `/api/revenue/audit` | GET |
| `/api/revenue/cash` | POST |
| `/api/revenue/project-budgets/:id` | PUT |
| `/api/products` | CRUD |
| `/api/subscriptions` | CRUD |
| `/api/income` | CRUD |
| `/api/invoices/:id/print` | GET |
| `/api/studio/meta` | GET |
| `/api/studio` | GET, POST |
| `/api/studio/:id` | GET, PATCH, DELETE |
| `/api/studio/:id/file` | GET |
| `/api/studio/:id/files` | PUT |
| `/api/studio/:id/history` | GET |
| `/api/studio/:id/restore` | POST |
| `/api/studio/:id/checks` | GET, POST |
| `/api/studio/:id/publish` | POST |
| `/api/studio/:id/unpublish` | POST |
| `/api/studio/:id/export.zip` | GET |
| `/api/market` | CRUD |
| `/api/market/:id/full` | GET |
| `/api/market/:id/research` | POST |
| `/api/trading/meta` | GET |
| `/api/trading/series` | GET |
| `/api/trading/series/:id` | GET, DELETE |
| `/api/trading/series/fetch` | POST |
| `/api/trading/series/synthetic` | POST |
| `/api/trading/series/import` | POST |
| `/api/trading/strategies` | CRUD |
| `/api/trading/journal` | CRUD |
| `/api/trading/backtests` | GET, POST |
| `/api/trading/backtests/:id` | GET, DELETE |
| `/api/trading/accounts` | GET, POST |
| `/api/trading/accounts/:id` | DELETE |
| `/api/trading/accounts/:id/trades` | POST |
| `/api/trading/position-size` | POST |
| `/api/trading/refresh` | POST |
| `/api/trading/quote` | GET |
| `/api/trading/analysis/:id` | GET |
| `/api/trading/risk` | POST |
| `/api/trading/briefing` | GET |
| `/api/content` | CRUD |
| `/api/content/meta` | GET |
| `/api/content/:id/convert` | POST |
| `/api/content/:id/export.md` | GET |

Studio pages: `/preview/:token/…` (private link, not signed in) and `/site/:slug/…` (published). Both run in a sandboxed origin.
